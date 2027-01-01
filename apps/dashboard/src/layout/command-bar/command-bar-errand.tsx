"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";

import { useWords } from "@frame/ui/words/words.ts";

import { DrawnCheck } from "../../atom/drawn-check/drawn-check.tsx";
import type { ErrandMark, ErrandTab } from "../../type/errand.types.ts";
import { useLeaving } from "../../util/leaving.ts";
import styles from "./command-bar-errand.module.css";
import { words } from "./command-bar-errand.words.ts";

/** How long a line stands at least, however fast the steps come. */
const STANDS_MS = 900;

/** The words are being worked on: the shimmer a running step has in the conversation, darker, for the glass over a page. */
const LIVE_TONE = "skeleton skeleton-text bg-base-content/70";
const SETTLED_TONE = "text-base-content/85";

/** What stands in the ring's place at an end that is not the check mark's. */
const SIGNS: Partial<Record<ErrandMark, string>> = {
  stopped: "lucide--circle-stop text-base-content/60",
};

/** One line of the tab; `seq` tells it from the one before. */
interface ErrandLine {
  readonly seq: number;
  readonly text: string;
  readonly tone: string;
}

/** The line that is read, and the one before it, which goes. */
interface ErrandLines {
  readonly read: ErrandLine;
  readonly before: ErrandLine | null;
}

/** A press leaves the focus, and the caret, in the box. */
function keepCaret(event: MouseEvent): void {
  event.preventDefault();
}

/**
 * THE ERRAND'S TAB, the first cell on the command bar's edge: a small ring of light that runs while the
 * assistant works, and one line that says what it is at. When it is done the ring closes and is a check
 * mark; when the person stopped it, a stop sign.
 *
 * A LINE CAN BE READ. It stands for a moment at least; of the lines that came meanwhile only the newest
 * is shown. It rolls out at the top as the next one comes in from below, and the tab glides to the
 * width of the new one.
 *
 * A press opens the whole of it. The tab comes up from behind the bar's edge, and goes back there when
 * `tab` is null (styles/pages/layout.css, WHAT STANDS OVER THE BAR IS ONE WITH IT).
 */
export function CommandBarErrand({
  tab,
  isShown,
  onPress,
}: {
  tab: ErrandTab | null;
  /** The errand stands open on the card. */
  isShown: boolean;
  onPress: () => void;
}) {
  const { shown, isLeaving, leavingRef } = useLeaving(tab);
  if (shown === null) return null;
  return (
    <div
      ref={leavingRef}
      className={`fc-chat-piece fc-chat-glide ${styles["fc-errand"]} ${isLeaving ? "fc-chat-piece-out" : ""}`.trim()}
      data-testid="command-bar-errand"
      data-mark={shown.mark}
    >
      <ErrandPress
        tab={shown}
        isLeaving={isLeaving}
        isShown={isShown}
        onPress={onPress}
      />
    </div>
  );
}

/** What stands in the tab. It is there as long as the tab is, so the next tab begins with a first line. */
function ErrandPress({
  tab,
  isLeaving,
  isShown,
  onPress,
}: {
  tab: ErrandTab;
  isLeaving: boolean;
  isShown: boolean;
  onPress: () => void;
}) {
  const said = useWords(words);
  const { read, before } = useErrandLines(tab, isLeaving);
  const { linesRef, width } = useWidthOf(read.seq);
  const sign = SIGNS[tab.mark];

  return (
    <button
      type="button"
      className={`${styles["fc-errand-press"]} focus-visible:outline-offset-[-2px]`}
      aria-label={tab.mark === "working" ? said.showWork : said.showAnswer}
      aria-expanded={isShown}
      title={tab.mark === "done" ? tab.words : undefined}
      onMouseDown={keepCaret}
      onClick={() => onPress()}
      data-testid="command-bar-errand-press"
    >
      {/* The tab opens and closes over this box, which keeps its own width meanwhile. */}
      <span className={styles["fc-errand-content"]}>
        <span className={styles["fc-errand-mark"]} aria-hidden="true">
          <span className={styles["fc-errand-ring"]} />
          {tab.mark === "done" && <DrawnCheck className="absolute inset-0" />}
          {sign !== undefined && (
            <span
              className={`${styles["fc-errand-sign"]} iconify absolute inset-0 size-3.5 ${sign}`}
            />
          )}
        </span>
        <span
          ref={linesRef}
          className={styles["fc-errand-lines"]}
          style={{ width }}
        >
          {before !== null && (
            <ErrandWords key={before.seq} line={before} isRead={false} />
          )}
          <ErrandWords key={read.seq} line={read} isRead />
        </span>
      </span>
    </button>
  );
}

/** One line. When it is no longer the one that is read it rolls out, and is gone then. */
function ErrandWords({ line, isRead }: { line: ErrandLine; isRead: boolean }) {
  const { shown, isLeaving, leavingRef } = useLeaving(isRead ? line : null);
  if (shown === null) return null;
  return (
    <span
      ref={leavingRef}
      className={`${styles["fc-errand-line"]} ${shown.seq > 1 ? styles["fc-errand-line-comes"] : ""} ${isLeaving ? styles["fc-errand-line-goes"] : ""}`.trim()}
    >
      <span className={shown.tone}>{shown.text}</span>
    </span>
  );
}

/**
 * The lines of the tab. The next one comes once the one before it could be read. What ends an errand, or
 * begins one, does not wait. Nothing comes any more while the tab goes.
 */
function useErrandLines(
  { mark, words: text }: ErrandTab,
  isLeaving: boolean,
): ErrandLines {
  const isWorking = mark === "working";
  const tone = isWorking ? LIVE_TONE : SETTLED_TONE;
  const [lines, setLines] = useState<ErrandLines>(() => ({
    read: { seq: 1, text, tone },
    before: null,
  }));
  const { read } = lines;

  /** Since when the line stands that is read. */
  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = performance.now();
  }, [read.seq]);

  // Before the browser paints, or the old words would be seen once more beside the new mark.
  const wasWorking = useRef(false);
  useLayoutEffect(() => {
    const waits = isWorking && wasWorking.current;
    wasWorking.current = isWorking && !isLeaving;
    if (isLeaving) return;
    if (text === read.text) return;
    const put = () =>
      setLines((now) => ({
        read: { seq: now.read.seq + 1, text, tone },
        before: now.read,
      }));
    const left = waits ? since.current + STANDS_MS - performance.now() : 0;
    if (left <= 0) {
      put();
      return;
    }
    const next = setTimeout(put, left);
    return () => clearTimeout(next);
  }, [isWorking, isLeaving, text, tone, read]);

  // A line that stands on has the tone of the mark it stands beside now; one that goes keeps its own.
  return text === read.text ? { ...lines, read: { ...read, tone } } : lines;
}

/** The room that the line with this `seq` needs, the last one in the element with `linesRef`; none until it is measured. */
function useWidthOf(seq: number): {
  readonly linesRef: RefObject<HTMLSpanElement | null>;
  readonly width: number | undefined;
} {
  const linesRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    const line = linesRef.current?.lastElementChild;
    if (line) setWidth(Math.ceil(line.getBoundingClientRect().width));
  }, [seq]);
  return { linesRef, width };
}
