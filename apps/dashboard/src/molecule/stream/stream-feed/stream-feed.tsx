"use client";

import {
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useWords } from "@frame/ui/words/words.ts";

import type { FirstPage } from "../../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../../service/stream.service.ts";
import type {
  StreamArrival,
  StreamPageTurn,
} from "../../../type/stream/stream.types.ts";
import { ColumnKeep } from "../../../util/stream/stream-keep.ts";
import {
  StreamLanding,
  columnMotion,
} from "../../../util/stream/stream-landing.ts";
import { ColumnGlide } from "../../../util/stream/stream-scroll.ts";
import {
  StreamWatch,
  mostInView,
  nearAfter,
} from "../../../util/stream/stream-watch.ts";
import {
  StreamTurnFrame,
  type StreamTurnFrameHandle,
} from "../stream-turn-frame/stream-turn-frame.tsx";
import { words } from "./words.ts";

/** The stream's one scroller — the content column. */
const CONTENT_COLUMN = "#layout-content";

/** What a turn never measured is taken to be high while its paint is skipped: one column-height. */
const TURN_WINDOW = "--fc-stream-turn-window";

/** What watches the column and moves it. */
interface ColumnParts {
  readonly column: HTMLElement;
  readonly glide: ColumnGlide;
  readonly watch: StreamWatch;
  readonly landing: StreamLanding;
  readonly keep: ColumnKeep;
  /** Carries out the arrival at a page, which is then done with. */
  arrive(
    arrival: StreamArrival,
    frames: readonly StreamTurnFrameHandle[],
  ): void;
}

/**
 * THE STREAM'S FEED — the conversation, drawn: one frame per page turn, oldest
 * first, in the content column, which is the ONE scroller.
 *
 * The feed owns the column's moves and nothing else:
 *
 * - an ARRIVAL at a page (`arrival` of the store) is carried out once the
 *   arriving frame is ready — one glide that puts the line above the turn at
 *   the column's top edge and holds it there until the column settles
 *   (`StreamLanding`);
 * - when the column SETTLES, the turn most in view becomes the live window's
 *   centre (`centreOn`) — scrolling never writes the address;
 * - the reader's PLACE is kept through every resize of the column and of the
 *   feed: a page drawn again at another height, the bar growing, the window
 *   resizing (`ColumnKeep`);
 * - the FOOT is the blank room that lets a short last page's line reach the
 *   column's top edge; a turn itself never gets a minimum height.
 */
export function StreamFeed({
  turns,
  firstId,
  first,
  nameOf,
}: {
  turns: readonly StreamPageTurn[];
  /** The turn of the page the server drew; empty while the list has not begun. */
  firstId: string;
  /** What the server drew. */
  first: FirstPage;
  /** What a page is called. */
  nameOf: (turn: StreamPageTurn) => string;
}) {
  const said = useWords(words);
  const navigating = useStream((stream) => stream.navigating);
  const liveness = useStream((stream) => stream.liveness);
  const address = useStream((stream) => stream.address);
  const centre = useStream((stream) => stream.centre);
  const centreOn = useStream((stream) => stream.centreOn);
  const arrival = useStream((stream) => stream.arrival);
  /** The turn playing the arrival motion, if the latest arrival appended one. */
  const entering = arrival?.enter === true ? arrival.turnId : null;

  /** What the last arrival said, for assistive technology. */
  const [announcement, setAnnouncement] = useState("");
  /** The turns standing within one column-height of the view. */
  const [near, setNear] = useState<ReadonlySet<string>>(new Set());
  /** The `seq` of the last arrival carried out. */
  const [handled, setHandled] = useState(0);
  /** Counts the frames that became ready: an arrival may wait for one of them. */
  const [readied, setReadied] = useState(0);

  /** A navigation is in flight, or an arrival has not landed yet. */
  const busy = navigating || (arrival?.seq ?? 0) > handled;
  const ids = turns.map(({ id }) => id).join(" ");

  const hostRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const partsRef = useRef<ColumnParts>(null);
  const framesRef = useRef(new Set<StreamTurnFrameHandle>());

  const keepFrame = useCallback((frame: StreamTurnFrameHandle | null) => {
    if (frame === null) return;
    const frames = framesRef.current;
    frames.add(frame);
    return () => {
      frames.delete(frame);
    };
  }, []);

  /** The frames on the screen, in the order of their turns. */
  function framesInOrder(): readonly StreamTurnFrameHandle[] {
    const drawn = new Map(
      Array.from(framesRef.current, (frame) => [frame.turnId(), frame]),
    );
    return turns.flatMap(({ id }) => drawn.get(id) ?? []);
  }

  /**
   * A resize of the column or of the feed — after layout, before paint. Both
   * heights are written by hand: the column has to have them before the glide
   * puts its line back, and the foot before the reader's place is put back.
   */
  const measure = useEffectEvent(() => {
    const host = hostRef.current;
    const foot = footRef.current;
    const parts = partsRef.current;
    if (host === null || foot === null || parts === null) return;
    const { column, glide, landing, keep } = parts;
    const height = column.clientHeight;
    if (height > 0) host.style.setProperty(TURN_WINDOW, `${height}px`);
    else host.style.removeProperty(TURN_WINDOW);
    foot.style.height = `${landing.footOf(column, framesInOrder(), foot)}px`;
    glide.reseat();
    keep.resized(glide.busy());
  });

  /**
   * The column settled: a landing still holding its line lets go (or holds on,
   * when its line moved since), and the turn most in view becomes the centre —
   * unless a move is still due: a pick made now would centre the window on the
   * turn it is leaving.
   */
  const settle = useEffectEvent(() => {
    const parts = partsRef.current;
    if (parts === null) return;
    if (!parts.glide.settle()) {
      parts.watch.release();
      return;
    }
    if (busy) return;
    const boxes = framesInOrder().map((frame) => ({
      id: frame.turnId(),
      box: frame.article(),
    }));
    const turn = mostInView(parts.column, boxes, centre);
    if (turn !== null) centreOn(turn);
  });

  // The first effect, so that the others find the parts.
  useLayoutEffect(() => {
    const host = hostRef.current;
    const end = endRef.current;
    const foot = footRef.current;
    const column = host?.closest(CONTENT_COLUMN);
    if (host === null || end === null || foot === null) return;
    if (!(column instanceof HTMLElement)) return;
    const keep = new ColumnKeep();
    const watch = new StreamWatch({
      settle: () => settle(),
      parked: () => {},
      near: (changes) => setNear((before) => nearAfter(before, changes)),
    });
    const glide = new ColumnGlide(() => {
      watch.release();
      keep.rebase();
    });
    const landing = new StreamLanding(
      host,
      glide,
      watch,
      columnMotion(),
      setAnnouncement,
    );
    partsRef.current = {
      column,
      glide,
      watch,
      landing,
      keep,
      arrive(next, frames) {
        setHandled(next.seq);
        landing.arrive(next, column, frames);
      },
    };
    watch.arm(column, end);
    const release = keep.arm(column, host, () => foot.offsetHeight);
    const boxes =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => measure());
    boxes?.observe(column);
    boxes?.observe(host);
    measure();
    return () => {
      glide.stop();
      watch.stop();
      landing.stop();
      boxes?.disconnect();
      release();
      partsRef.current = null;
    };
  }, []);

  const watchFrames = useEffectEvent(() => {
    const boxes = framesInOrder().map((frame) => frame.article());
    partsRef.current?.watch.watchFrames(boxes);
  });

  useLayoutEffect(() => {
    watchFrames();
  }, [ids]);

  /** Carries the newest arrival out, once; while its page is not drawn yet, nothing chases the column. */
  const arrive = useEffectEvent(() => {
    const parts = partsRef.current;
    if (parts === null || arrival === null || arrival.seq <= handled) return;
    const frames = framesInOrder();
    const frame = frames.find(
      (candidate) => candidate.turnId() === arrival.turnId,
    );
    if (frame === undefined || (frame.live() && !frame.ready())) {
      parts.glide.halt();
      return;
    }
    parts.arrive(arrival, frames);
  });

  // The frame comes, is drawn and is read at different moments: tried again at each of them.
  useLayoutEffect(() => {
    arrive();
  }, [arrival, ids, liveness, readied]);

  return (
    <div ref={hostRef} className="relative block">
      {/* The end mark is what the watch reads "the column stands at its end" from;
          the foot is the blank room that lets a short last page's line reach the
          column's top. */}
      <div
        className="flex flex-col"
        role="feed"
        aria-label={said.feed}
        aria-busy={busy}
        data-testid="stream"
      >
        {turns.map((turn, index) => {
          const { id, draw } = turn;
          const isFirst = id === firstId;
          return (
            <StreamTurnFrame
              key={isFirst ? "first" : id}
              ref={keepFrame}
              turn={turn}
              position={index + 1}
              setSize={turns.length}
              live={liveness.get(id) !== "unmounted"}
              address={id === address}
              inView={id === centre}
              near={near.has(id)}
              entering={id === entering}
              last={index === turns.length - 1}
              first={isFirst && draw === 0 ? first : undefined}
              nameOf={nameOf}
              onReady={() => setReadied((count) => count + 1)}
            />
          );
        })}
        <div ref={endRef} className="h-px" aria-hidden="true" />
      </div>

      <div ref={footRef} aria-hidden="true" data-testid="stream-foot" />

      <p className="sr-only" aria-live="polite" data-testid="stream-announce">
        {announcement}
      </p>
    </div>
  );
}
