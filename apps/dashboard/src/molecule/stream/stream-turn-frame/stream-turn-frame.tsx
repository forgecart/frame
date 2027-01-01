"use client";

import {
  Fragment,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type Ref,
} from "react";

import {
  TurnPage,
  useTurnPage,
  type FirstPage,
} from "../../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../../service/stream.service.ts";
import type {
  StreamFrameHandle,
  StreamPageTurn,
} from "../../../type/stream/stream.types.ts";
import {
  readTurnHeading,
  turnHeadingOf,
} from "../../../util/stream/stream-heading.ts";
import { TurnReader } from "../../../util/stream/stream-turn-reader.ts";
import {
  isFilledIn,
  isMerchantEdit,
} from "../../../util/stream/stream-turn-touch.ts";
import { StreamTurnBand } from "../stream-turn-band/stream-turn-band.tsx";
import { StreamTurnFailed } from "../stream-turn-failed/stream-turn-failed.tsx";
import { StreamTurnScope } from "../stream-turn-scope/stream-turn-scope.tsx";
import { StreamTurnShimmer } from "../stream-turn-shimmer/stream-turn-shimmer.tsx";
import styles from "./stream-turn-frame.module.css";

/** The line between a page and what stands before or after it. */
const LINE_CLASSES =
  "border-base-content/10 mt-8 border-t pt-8 md:mt-12 md:pt-12";

/** The frame, as the feed asks it. It answers with what is on the screen at that moment. */
export interface StreamTurnFrameHandle extends StreamFrameHandle {
  /** The turn's page is to be drawn. */
  live(): boolean;
  /** The page is drawn and was read once, or failed to draw — an arrival may land on it. */
  ready(): boolean;
}

interface StreamTurnFrameProps {
  ref?: Ref<StreamTurnFrameHandle>;
  turn: StreamPageTurn;
  /** The turn's 1-based position among the feed's entries, and how many there are. */
  position: number;
  setSize: number;
  /** The turn's page is drawn; else its shimmer stands. */
  live: boolean;
  /** The turn is the one whose URL the browser shows. */
  address?: boolean;
  /** The turn is the one most in view. */
  inView?: boolean;
  /** The turn stands within one column-height of the view. */
  near?: boolean;
  /** The turn plays the arrival motion. */
  entering?: boolean;
  /** The turn is the feed's last entry — no line follows it. */
  last?: boolean;
  /** The turn follows a line of the conversation — its own line stands before it. */
  lead?: boolean;
  /** The page the server drew, for the turn that takes it over. */
  first?: FirstPage;
  /** What a page is called: its own title, else what the navigation calls its URL. */
  nameOf: (turn: StreamPageTurn) => string;
  /** The frame has become ready. */
  onReady?: () => void;
}

/**
 * ONE PAGE TURN'S FRAME — the article a turn stands in, and the one place its
 * page is drawn and taken away.
 *
 * While the turn is LIVE the frame draws its page from the turn's URL through
 * the turn outlet, under a scope of the turn's own (`useTurn()`), and reads
 * the page's title, trail and height back to the store on every resize and
 * mutation. While it is not, the page is gone and the article stands at the
 * height last read, filled by the shimmer — which also stands while a live
 * turn's page is on its way, so a turn coming back never collapses first.
 *
 * The frame draws NO heading: the page's own header is the turn's heading. It
 * keeps the page it holds when the turn's query, fragment or pane moved, and
 * draws a fresh one when the turn's `draw` count did.
 *
 * A page the merchant TYPED INTO keeps its turn drawn wherever the column goes
 * (`touch` of the store). A turn that waits for such a page of its own store
 * family says so in its shimmer.
 *
 * While a drawn page's own title is scrolled above the column, the frame
 * stands the page's COMPACT TITLE PILL over it (`StreamTurnBand`) and
 * tells the turn's scope, so the page's own sticky bars stand under its row.
 *
 * A window — a question, a sheet — that a page left open when the merchant
 * went on to another page stays open, but out of sight: it would lie over the
 * page he went to and take every press there. It stands again when he is back.
 */
export function StreamTurnFrame({
  ref,
  turn,
  position,
  setSize,
  live,
  address = false,
  inView = false,
  near = false,
  entering = false,
  last = false,
  lead = false,
  first,
  nameOf,
  onReady,
}: StreamTurnFrameProps) {
  const { id, draw, height, family } = turn;
  const recordReading = useStream((stream) => stream.recordReading);
  const touch = useStream((stream) => stream.touch);
  /** The drawn page holds unsaved input. */
  const holding = useStream((stream) => stream.state.held.includes(id));
  const arriving = useStream((stream) => stream.arrival?.turnId === id);

  const drawn = useTurnPage(turn, live, first);
  const page = live ? drawn.page : null;
  const failed = live && drawn.failed;
  /**
   * The shimmer stands, at the height the turn last had: while the turn is
   * unmounted, and while a live turn's page is still being drawn — a lazy
   * page loading — so a turn never collapses on its way back.
   */
  const standing = !failed && page === null;
  /**
   * A live turn far from the view: its paint is skipped until it comes near —
   * never while its page holds unsaved input, whose question (a fixed modal)
   * must show wherever the column stands.
   */
  const offscreen = live && !near && !holding;
  const label = nameOf(turn);

  const articleRef = useRef<HTMLElement>(null);
  /** The box the page is drawn in. */
  const [box, setBox] = useState<HTMLElement | null>(null);
  /** The drawn page's heading as the last read found it — `null` while none is drawn. */
  const [heading, setHeading] = useState<HTMLElement | null>(null);
  /** The drawn page was read once. */
  const [wasRead, setWasRead] = useState(false);
  const ready = failed || (page !== null && wasRead);
  /** The compact title pill stands — the article's mark, and the turn scope's `titlePinned`. */
  const [pillOn, setPillOn] = useState(false);
  /** What stands in the boxes of the page the server drew was looked at. */
  const lookedAtRef = useRef(false);

  /**
   * The merchant went on from this page to another: a window it left open is out
   * of sight (`data-stream-turn-left`) until he is back. He is where the
   * browser's address is, or where the column was sent last — to a page that is
   * asked whether it may leave, for one. A turn he only scrolled to was never
   * left, and one he left and scrolled back to is his again with the first press
   * in it. Worked out while drawing: an effect would come one drawing late, and
   * the window would lie over the other page for that long.
   */
  const here = address || arriving;
  const [left, setLeft] = useState(false);
  const [wasHere, setWasHere] = useState(here);
  if (wasHere !== here) {
    setWasHere(here);
    setLeft(!here);
  }

  /** The page's title and trail and the article's height go to the store — once the page is drawn. */
  const read = useEffectEvent((measured: number) => {
    // A reading from before the list began belongs to no turn.
    if (id === "" || page === null) return;
    if (box === null || box.lastElementChild === null) return;
    recordReading(id, { ...readTurnHeading(box), height: measured });
    setHeading(turnHeadingOf(box));
    setWasRead(true);
    if (first === undefined || lookedAtRef.current) return;
    lookedAtRef.current = true;
    const boxes = Array.from(box.querySelectorAll("input, textarea"));
    if (boxes.some(isFilledIn)) touch(id, true);
  });

  // Armed again when the id is there, for what was read before it came is lost.
  useLayoutEffect(() => {
    const article = articleRef.current;
    if (article === null) return;
    const reader = new TurnReader((measured) => read(measured));
    reader.arm(article);
    return () => reader.stop();
  }, [id]);

  // The page goes, and what was typed into it with it: nothing of it is kept.
  useLayoutEffect(() => {
    if (!live) return;
    return () => {
      touch(id, false);
      setHeading(null);
      setWasRead(false);
    };
  }, [live, draw, id, touch]);

  /** What the handle answers from: one handle stays for as long as the frame does. */
  const content = page === null ? null : box;
  const nowRef = useRef({ id, label, live, ready, content });
  useLayoutEffect(() => {
    nowRef.current = { id, label, live, ready, content };
  }, [id, label, live, ready, content]);

  useImperativeHandle(ref, () => {
    const article = articleRef.current;
    if (article === null) throw new Error("The frame is not drawn.");
    return {
      turnId: () => nowRef.current.id,
      article: () => article,
      heading() {
        const drawnIn = nowRef.current.content;
        return drawnIn === null ? null : turnHeadingOf(drawnIn);
      },
      leadLine: () => lineOf(article, "lead"),
      trailLine: () => lineOf(article, "trail"),
      label: () => nowRef.current.label,
      live: () => nowRef.current.live,
      ready: () => nowRef.current.ready,
    };
  }, []);

  const tellReady = useEffectEvent(() => onReady?.());

  useLayoutEffect(() => {
    if (ready) tellReady();
  }, [ready]);

  /** The failed page is drawn again. */
  function retry() {
    touch(id, false);
    setHeading(null);
    setWasRead(false);
    drawn.retry();
  }

  /**
   * The merchant edited a control of the drawn page: the turn stays drawn wherever
   * the column goes. A button in the small bar is heard here too: React hears an
   * event where it drew the element, and not where the element stands now.
   */
  function edited({ nativeEvent }: FormEvent) {
    if (isMerchantEdit(nativeEvent)) touch(id, true);
  }

  /** The merchant works in this turn again, whichever way he came to it. */
  function cameBack() {
    setLeft(false);
  }

  /** What the compact title pill stands on — a drawn page with a title only, or there is no run for one. */
  const title = turn.title ?? "";
  const band =
    page !== null && box !== null && heading !== null && title !== "" ? (
      <div className={styles["fc-stream-turn-run"]} data-stream-turn-run="">
        <StreamTurnBand
          heading={heading}
          page={box}
          title={title}
          onStand={setPillOn}
        />
      </div>
    ) : null;

  const size = height === null ? undefined : `${height}px`;
  const style: CSSProperties & { "--fc-stream-turn-last"?: string } = {
    height: standing ? size : undefined,
    "--fc-stream-turn-last": size,
  };
  return (
    <div className="contents">
      <article
        ref={articleRef}
        className={`${styles["fc-stream-turn"]} flex flex-col ${standing ? "overflow-hidden" : ""}`}
        style={style}
        aria-label={label}
        aria-posinset={position}
        aria-setsize={setSize}
        aria-busy={live && standing ? "true" : undefined}
        data-stream-turn={id}
        data-stream-turn-state={standing ? "unmounted" : "live"}
        data-stream-turn-address={address ? "" : undefined}
        data-stream-turn-view={inView ? "" : undefined}
        data-stream-turn-offscreen={offscreen ? "" : undefined}
        data-stream-turn-enter={entering ? "" : undefined}
        data-stream-turn-family={family ?? undefined}
        data-stream-turn-pill={pillOn ? "" : undefined}
        data-stream-turn-left={left ? "" : undefined}
        onPointerDown={cameBack}
        onFocus={cameBack}
        data-testid="stream-turn"
      >
        {lead && (
          <div
            className={LINE_CLASSES}
            role="separator"
            data-stream-turn-line="lead"
            data-testid="stream-turn-separator"
          />
        )}

        {standing && (
          <StreamTurnShimmer
            turn={turn}
            label={label}
            live={live}
            nameOf={nameOf}
          />
        )}

        {failed && <StreamTurnFailed onRetry={retry} />}

        {/* THE STAGE: the page, and over it the RUN of its compact title bar — one
            grid cell holds both, so the bar takes no room and nothing moves when it
            comes or goes.

            THE COMPACT TITLE PILL is the page's title as its own small surface at
            the column's top-left while the page's own title is scrolled above it.
            It is sticky inside the run, and the run is the page's first nine tenths
            (`--fc-stream-turn-bar-run`): the bar stops there and leaves with its
            page, and never stands over the line under the page or the next turn.
            While the pill stands, the article moves the line the page's sticky bars
            pin to under the row. */}
        <div className={styles["fc-stream-turn-stage"]}>
          {band}

          {/* A plain block box: a page lays out in a turn as it would by itself in
              the content column. It stays where it is while the bar, the shimmer and
              the message come and go around it, or the page in it would be drawn
              anew. */}
          <div
            ref={setBox}
            className={`min-w-0 ${band ? styles["fc-stream-turn-page-under-pill"] : ""}`}
            hidden={standing || failed}
            onInput={edited}
            onChange={edited}
            data-stream-turn-page=""
          >
            <Fragment key={draw}>
              {page && (
                <StreamTurnScope
                  seat={{
                    id,
                    inView,
                    near,
                    isAddress: address,
                    titlePinned: pillOn,
                    box: articleRef,
                  }}
                  page={page.recognised}
                >
                  <TurnPage page={page} onFail={drawn.onFail} />
                </StreamTurnScope>
              )}
            </Fragment>
          </div>
        </div>

        {!last && (
          <div
            className={LINE_CLASSES}
            role="separator"
            data-stream-turn-line="trail"
            data-testid="stream-turn-separator"
          />
        )}
      </article>
    </div>
  );
}

/** The line of `article` before or after its page; `null` when it draws none. */
function lineOf(
  article: HTMLElement,
  side: "lead" | "trail",
): HTMLElement | null {
  const line = article.querySelector(
    `:scope > [data-stream-turn-line="${side}"]`,
  );
  return line instanceof HTMLElement ? line : null;
}
