"use client";

import {
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { usePerson } from "@frame/data/person/person-provider.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { useBarSeat } from "../../../layout/stream-shell/bar-seat.ts";
import { useChatNow } from "../../../service/stream-chat.service.ts";
import type { FirstPage } from "../../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../../service/stream.service.ts";
import type {
  StreamArrival,
  StreamChatTurn,
  StreamEntry,
  StreamPageTurn,
} from "../../../type/stream/stream.types.ts";
import { ColumnKeep } from "../../../util/stream/stream-keep.ts";
import {
  StreamLanding,
  columnMotion,
} from "../../../util/stream/stream-landing.ts";
import { leadLines } from "../../../util/stream/stream-lines.ts";
import { ColumnGlide } from "../../../util/stream/stream-scroll.ts";
import { readStreamSpan } from "../../../util/stream/stream-span.ts";
import {
  StreamWatch,
  mostInView,
  nearAfter,
} from "../../../util/stream/stream-watch.ts";
import { StreamChatLine } from "../stream-chat-line/stream-chat-line.tsx";
import {
  StreamTurnFrame,
  type StreamTurnFrameHandle,
} from "../stream-turn-frame/stream-turn-frame.tsx";
import { words } from "./words.ts";

/** The stream's one scroller — the content column. */
const CONTENT_COLUMN = "#layout-content";

/** What a turn never measured is taken to be high while its paint is skipped: one column-height. */
const TURN_WINDOW = "--fc-stream-turn-window";

/** Where a chat line stands across the feed from `sm` up, and how wide it is. */
const LINE_START = "--fc-stream-line-start";
const LINE_WIDTH = "--fc-stream-line-width";

/** What watches the column and moves it. */
interface ColumnParts {
  readonly column: HTMLElement;
  readonly glide: ColumnGlide;
  readonly watch: StreamWatch;
  readonly landing: StreamLanding;
  readonly keep: ColumnKeep;
  /** One observer over every box the feed's numbers are read from. */
  readonly boxes: ResizeObserver | null;
  /** Carries out the arrival at a page, which is then done with. */
  arrive(
    arrival: StreamArrival,
    frames: readonly StreamTurnFrameHandle[],
  ): void;
  /**
   * Carries out the arrival of a chat line: the merchant's own is gone to, a reply
   * only when he is parked at the end, and else he is offered the way there.
   */
  follow(arrival: StreamArrival): void;
  /** Down to the newest line. */
  toEnd(): void;
}

/**
 * THE STREAM'S FEED — the conversation, drawn: one frame per page turn and one
 * line per thing said or answered, oldest first, in the content column, which is
 * the ONE scroller.
 *
 * The feed owns the column's moves and nothing else:
 *
 * - an ARRIVAL at a page (`arrival` of the store) is carried out once the
 *   arriving frame is ready — one glide that puts the line above the turn at
 *   the column's top edge and holds it there until the column settles
 *   (`StreamLanding`);
 * - an arrival of a CHAT LINE takes the column to its end: always for the
 *   merchant's own line, and for a reply only while he stands at the end —
 *   scrolled away he is left where he is, and the "New reply" pill offers the
 *   way down;
 * - when the column SETTLES, the turn most in view becomes the live window's
 *   centre (`centreOn`) — scrolling never writes the address;
 * - the reader's PLACE is kept through every resize of the column and of the
 *   feed: a page drawn again at another height, the bar growing, the window
 *   resizing (`ColumnKeep`);
 * - the FOOT is the blank room that lets a short last page's line reach the
 *   column's top edge; a turn itself never gets a minimum height.
 */
export function StreamFeed({
  entries,
  firstId,
  first,
  nameOf,
}: {
  /** The pages and what was said and answered, oldest first. */
  entries: readonly StreamEntry[];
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
  /** The bar's middle cell — the chat lines stand in its span; `null` while no bar is up. */
  const seat = useBarSeat();
  /** The page turns that draw their line BEFORE themselves. */
  const leads = leadLines(entries);

  /** What the last arrival said, for assistive technology. */
  const [announcement, setAnnouncement] = useState("");
  /** The turns standing within one column-height of the view. */
  const [near, setNear] = useState<ReadonlySet<string>>(new Set());
  /** A reply landed while the reader was scrolled away from the end. */
  const [newReply, setNewReply] = useState(false);
  /** The `seq` of the last arrival carried out. */
  const [handled, setHandled] = useState(0);
  /** Counts the frames that became ready: an arrival may wait for one of them. */
  const [readied, setReadied] = useState(0);

  /** A navigation is in flight, or an arrival has not landed yet. */
  const busy = navigating || (arrival?.seq ?? 0) > handled;
  /** The turns that have a frame: a chat line has none. */
  const ids = entries
    .flatMap(({ kind, id }) => (kind === "page" ? [id] : []))
    .join(" ");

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
    return entries.flatMap(({ id }) => drawn.get(id) ?? []);
  }

  /** The chat lines' span, written once on the box they all stand in. */
  const measureSpan = useEffectEvent(() => {
    const host = hostRef.current;
    if (host === null) return;
    const span = readStreamSpan(host, seat);
    if (span === null) {
      host.style.removeProperty(LINE_START);
      host.style.removeProperty(LINE_WIDTH);
      return;
    }
    host.style.setProperty(LINE_START, `${span.start}px`);
    host.style.setProperty(LINE_WIDTH, `${span.width}px`);
  });

  /**
   * A resize of the column, of the feed or of the seat — after layout, before
   * paint. All of it is written by hand: the column has to have the heights
   * before the glide puts its line back, and the foot before the reader's place
   * is put back.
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
    measureSpan();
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
      parked: (parked) => {
        if (parked) setNewReply(false);
      },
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
    const boxes =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => measure());
    partsRef.current = {
      column,
      glide,
      watch,
      landing,
      keep,
      boxes,
      arrive(next, frames) {
        setHandled(next.seq);
        landing.arrive(next, column, frames);
      },
      follow(next) {
        setHandled(next.seq);
        if (next.kind === "end" || watch.parked()) this.toEnd();
        else setNewReply(true);
      },
      toEnd() {
        setNewReply(false);
        landing.toEnd(column);
      },
    };
    watch.arm(column, end);
    const release = keep.arm(column, host, () => foot.offsetHeight);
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

  useLayoutEffect(() => {
    measureSpan();
    if (seat === null) return;
    const boxes = partsRef.current?.boxes;
    boxes?.observe(seat);
    return () => boxes?.unobserve(seat);
  }, [seat]);

  const watchFrames = useEffectEvent(() => {
    const boxes = framesInOrder().map((frame) => frame.article());
    partsRef.current?.watch.watchFrames(boxes);
  });

  useLayoutEffect(() => {
    watchFrames();
  }, [ids]);

  /**
   * Carries the newest arrival out, once. A chat line waits for nothing; while an
   * arriving page is not drawn yet, nothing chases the column.
   */
  const arrive = useEffectEvent(() => {
    const parts = partsRef.current;
    if (parts === null || arrival === null || arrival.seq <= handled) return;
    if (arrival.kind === "end" || arrival.kind === "reply") {
      parts.follow(arrival);
      return;
    }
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
        {entries.map((entry, index) => {
          const { id, position } = entry;
          const last = index === entries.length - 1;
          if (entry.kind === "bubble")
            return (
              <StreamBubble
                key={id}
                turn={entry.turn}
                position={position}
                setSize={entries.length}
                last={last}
              />
            );
          const { turn } = entry;
          const isFirst = id === firstId;
          return (
            <StreamTurnFrame
              key={isFirst ? "first" : id}
              ref={keepFrame}
              turn={turn}
              position={position}
              setSize={entries.length}
              live={liveness.get(id) !== "unmounted"}
              address={id === address}
              inView={id === centre}
              near={near.has(id)}
              entering={id === entering}
              last={last}
              lead={leads.has(id)}
              first={isFirst && turn.draw === 0 ? first : undefined}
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

      {/* THE PILL — a reply landed while the reader was scrolled away: it stands
          1rem above the command bar (the column ends at the bar's top edge) until
          he reaches the end or presses it. */}
      {newReply && (
        <div className="pointer-events-none sticky bottom-4 z-10 flex h-0 justify-center">
          <button
            type="button"
            className="btn btn-neutral btn-sm pointer-events-auto -translate-y-full rounded-full shadow-md"
            onClick={() => partsRef.current?.toEnd()}
            data-testid="stream-new-reply"
          >
            {said.newReply}
            <span
              className="iconify lucide--arrow-down size-4"
              aria-hidden="true"
            />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * A chat line stands in the span of the bar's middle cell, so the question, the
 * answer and the box read as one column. Below `sm` the bar's buttons leave the
 * box a span too narrow to read a table or a line of code in, so there a line
 * takes the column's own width.
 */
function StreamBubble({
  turn,
  position,
  setSize,
  last,
}: {
  turn: StreamChatTurn;
  /** The line's 1-based position among the feed's entries, and how many there are. */
  position: number;
  setSize: number;
  /** The line is the feed's last entry. */
  last: boolean;
}) {
  const said = useWords(words);
  const now = useChatNow();
  const { person } = usePerson();
  const isSaid = turn.kind === "said";
  return (
    <div
      className="py-3 motion-safe:transition-[opacity,visibility] motion-safe:duration-300 sm:ms-[var(--fc-stream-line-start,auto)] sm:me-auto sm:w-[var(--fc-stream-line-width,80%)]"
      role="article"
      aria-label={isSaid ? said.said : said.answered}
      aria-posinset={position}
      aria-setsize={setSize}
      data-stream-bubble={turn.id}
      data-author={isSaid ? "merchant" : "assistant"}
      data-testid="stream-bubble"
    >
      <StreamChatLine
        turn={turn}
        writing={turn.kind === "answer" && turn.pending && last}
        now={now}
        person={
          person && {
            name: `${person.firstName} ${person.lastName}`.trim(),
            email: person.emailAddress,
          }
        }
      />
    </div>
  );
}
