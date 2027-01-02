"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefCallback,
} from "react";

import { usePerson } from "@frame/data/person/person-provider.ts";
import { ReaderAtEnd } from "@frame/ui/util/reader-at-end.util.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { StreamChatLine } from "../../molecule/stream/stream-chat-line/stream-chat-line.tsx";
import { useChatNow } from "../../service/stream-chat.service.ts";
import type { StreamChatTurn } from "../../type/stream/stream.types.ts";
import { useLeaving } from "../../util/leaving.ts";
import styles from "./command-bar-answer.module.css";
import { words } from "./command-bar-answer.words.ts";

/** How near the end the reader still counts as following it. */
const END_SLACK_PX = 32;

interface CardProps {
  /** The question, and what was answered to it so far. */
  lines: readonly StreamChatTurn[];
  /** The reader folded them away. */
  onFolded: () => void;
  /** The reader left their end to read further up. */
  onScrolled: () => void;
  /** The card's height, whenever it is another. */
  onMeasured: (height: number) => void;
}

/**
 * THE QUESTION AND ITS ANSWER, on a card over the command bar, while the conversation
 * that has them is out of view: the same lines, drawn as the conversation draws
 * them. The card is as tall as they need and no taller than under half the window; from
 * there they scroll, and stay with the end while the answer is written until the reader
 * goes up.
 *
 * It and the bar are one shape: the bar's glass is drawn as high as the card says it is
 * (`onMeasured`). It stands over the page and takes no room from it.
 *
 * ONCE IT HAS COME UP IT KEEPS PACE WITH THE WORDS (`data-grows`): a line that is being written is
 * covered until the card is as tall as it needs.
 *
 * It goes back into the bar when `lines` is null (styles/pages/layout.css, THE CARD IS ONE WITH THE
 * PLATE).
 */
export function CommandBarAnswer({
  lines,
  ...told
}: Omit<CardProps, "lines"> & {
  lines: CardProps["lines"] | null;
}) {
  const { shown, isLeaving, leavingRef } = useLeaving(lines);

  /** How often a card came. One that comes while the last one still goes is another card, and rises too. */
  const [times, setTimes] = useState(0);
  const [wasWanted, setWasWanted] = useState(lines !== null);
  if (wasWanted !== (lines !== null)) {
    setWasWanted(lines !== null);
    if (lines !== null) setTimes(times + 1);
  }

  if (shown === null) return null;
  return (
    <Card
      key={times}
      lines={shown}
      isLeaving={isLeaving}
      leavingRef={leavingRef}
      {...told}
    />
  );
}

function Card({
  lines,
  isLeaving,
  leavingRef,
  onFolded,
  onScrolled,
  onMeasured,
}: CardProps & {
  isLeaving: boolean;
  leavingRef: RefCallback<HTMLElement>;
}) {
  const said = useWords(words);
  const now = useChatNow();
  const { person } = usePerson();

  const [height, setHeight] = useState(0);
  /** It stands, and is another height because of its lines. */
  const [grows, setGrows] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [reader] = useState(() => new ReaderAtEnd(END_SLACK_PX));

  function onScroll(): void {
    if (scrollerRef.current === null) return;
    reader.scrolled(scrollerRef.current);
    if (!reader.stays) onScrolled();
  }

  /** The lines grew, or have another width: the card is as tall as they are, and the end stays in view. */
  const measure = useEffectEvent(() => {
    const scroller = scrollerRef.current;
    if (scroller === null || bodyRef.current === null) return;
    if (reader.stays) scroller.scrollTop = scroller.scrollHeight;
    const next = bodyRef.current.offsetHeight;
    if (next === height) return;
    setGrows(height > 0);
    setHeight(next);
    onMeasured(next);
  });

  useEffect(() => {
    if (bodyRef.current === null || contentRef.current === null) return;
    const watched = new ResizeObserver(() => measure());
    watched.observe(bodyRef.current, { box: "border-box" });
    watched.observe(contentRef.current);
    return () => watched.disconnect();
  }, []);

  return (
    <div
      ref={leavingRef}
      className={`fc-command-bar-answer ${styles.host} ${isLeaving ? "fc-command-bar-answer-out" : ""}`.trim()}
      style={{ height: `${height}px` }}
      data-grows={grows ? "" : undefined}
      data-testid="command-bar-answer"
    >
      {/* The lines take the card's width and leave the fold its corner. Under them, at the bar's edge, the
          room of what stands there stays free: no line ever comes behind it. */}
      <div ref={bodyRef} className={styles["fc-command-bar-answer-body"]}>
        <div
          ref={scrollerRef}
          className={`${styles["fc-command-bar-answer-lines"]} max-h-[min(45dvh,26rem)] overflow-y-auto overscroll-contain ps-3 pe-12 lg:ps-6 lg:pe-16`}
          onScroll={onScroll}
        >
          <div
            ref={contentRef}
            className="flex flex-col gap-4"
            role="log"
            aria-label={said.questionAndAnswer}
          >
            {lines.map((line, index) => (
              <StreamChatLine
                key={line.id}
                turn={line}
                writing={
                  line.kind === "answer" &&
                  line.pending &&
                  index === lines.length - 1
                }
                now={now}
                person={
                  person && {
                    name: `${person.firstName} ${person.lastName}`.trim(),
                    email: person.emailAddress,
                  }
                }
              />
            ))}
          </div>
        </div>
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-sm btn-square absolute end-2 top-2 lg:end-4"
        aria-label={said.fold}
        title={said.fold}
        onClick={() => onFolded()}
        data-testid="command-bar-answer-fold"
      >
        <span
          className="iconify lucide--chevron-down size-4"
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
