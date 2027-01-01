"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";

import type { Row } from "@frame/data/chat/chats.ts";
import { useWords } from "@frame/ui/words/words.ts";

import {
  queueAnnouncement,
  queueHeadLine,
} from "../../util/chat-queue-words.util.ts";
import { useLeaving } from "../../util/leaving.ts";
import { words } from "./words.ts";

/** How many rows stand before the rest folds behind "+n more". */
const ROWS_AT_REST = 3;

interface ChatQueueTrayProps {
  /** The open conversation. */
  threadId: string | null;
  /** What waits at the engine, in the order in which it goes. */
  waiting: readonly Row[];
  /** What has no answer from the engine yet. */
  unsent: readonly {
    readonly id: string;
    readonly text: string;
    readonly pictures: readonly unknown[];
  }[];
  /** Another line says why the first one waits. */
  hasReason: boolean;
  /** The work that runs is being stopped. */
  isStopping: boolean;
  /** The runs that are being taken back. */
  takingBack: ReadonlySet<string>;
  /** What became of a message that no longer waits. */
  wasTakenBack: (id: string) => boolean;
  /** The button at a message that waits was pressed. */
  onTakeBack: (runId: string) => void;
  /** The button at a message that is not sent was pressed. */
  onTakeAway: (id: string) => void;
}

/** A press on a tray button leaves the caret where it is — in the box. */
function keepCaret(event: MouseEvent): void {
  event.preventDefault();
}

/**
 * THE QUEUE, OVER THE BOX — the messages that the assistant has not begun yet, as pieces of
 * their own above the command bar (`fc-chat-piece`).
 *
 * A row either WAITS at the engine, which sends it in its turn, or is NOT SENT YET: the engine
 * has not answered for it, and the row says so. Those that wait come first, and the head line
 * counts them alone. Each can be taken back on its own. One that is being taken back keeps its
 * row until the caller takes it out, and its button tells nothing more: it is `aria-disabled`
 * and not `disabled`, or the focus would fall out of it, and out of the box.
 *
 * It draws nothing while there is no message, and stays mounted: its one `aria-live` line says
 * what happened to the queue, the last message leaving included. What waited already when the
 * conversation was opened is no news. The outer element is `display: contents`, so an empty tray
 * takes no place in the column it stands in. Its buttons never take the caret out of the box.
 */
export function ChatQueueTray({
  threadId,
  waiting,
  unsent,
  hasReason,
  isStopping,
  takingBack,
  wasTakenBack,
  onTakeBack,
  onTakeAway,
}: ChatQueueTrayProps) {
  const said = useWords(words);

  /** Every row is listed — "+n more" was opened. */
  const [isExpanded, setIsExpanded] = useState(false);
  const count = waiting.length + unsent.length;
  if (isExpanded && count <= ROWS_AT_REST) setIsExpanded(false);

  /** What the screen reader is told happened to the queue. */
  const [announcement, setAnnouncement] = useState("");
  /** The queue as it was last announced. */
  const told = useRef<{
    threadId: string | null;
    ids: readonly string[];
  }>(null);
  useEffect(() => {
    const before = told.current;
    const ids = waiting.map(({ id }) => id);
    told.current = { threadId, ids };
    if (before === null || before.threadId !== threadId) {
      setAnnouncement("");
      return;
    }
    const news = queueAnnouncement(before.ids, ids, wasTakenBack);
    if (news !== null) setAnnouncement(news);
  }, [threadId, waiting, wasTakenBack]);

  const head = queueHeadLine({
    waiting: waiting.length,
    hasReason,
    isStopping,
  });
  // One object, and the same one while it says the same: it is kept while the tray goes.
  const queue = useMemo(() => {
    const rows = [
      ...waiting.map(({ id, text, pictures, runId }) => ({
        id,
        text,
        files: pictures.length,
        isUnsent: false,
        runId,
        isGoingBack: runId !== null && takingBack.has(runId),
      })),
      ...unsent.map(({ id, text, pictures }) => ({
        id,
        text,
        files: pictures.length,
        isUnsent: true,
        runId: null,
        isGoingBack: false,
      })),
    ];
    return rows.length === 0 ? null : { head, rows, isExpanded };
  }, [waiting, unsent, takingBack, head, isExpanded]);
  const { shown, isLeaving, leavingRef } = useLeaving(queue);

  /** How many rows the fold holds. */
  const folded = shown === null ? 0 : shown.rows.length - ROWS_AT_REST;

  return (
    <div className="contents">
      <p className="sr-only" aria-live="polite" data-testid="chat-queue-live">
        {announcement}
      </p>
      {shown !== null && (
        <div
          ref={leavingRef}
          className={`fc-chat-pieces flex min-w-0 flex-col gap-1 ${isLeaving ? "fc-chat-pieces-out" : ""}`.trim()}
          role="group"
          aria-label={said.queued}
          data-testid="chat-queue"
        >
          {shown.head !== null && (
            <div
              className="fc-chat-piece text-base-content/70 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
              data-testid="chat-queue-head"
            >
              <p className="min-w-0 flex-1">{shown.head}</p>
            </div>
          )}
          <ul className="fc-chat-pieces flex min-w-0 flex-col gap-1">
            {(shown.isExpanded
              ? shown.rows
              : shown.rows.slice(0, ROWS_AT_REST)
            ).map(({ id, text, files, isUnsent, runId, isGoingBack }) => (
              <li
                key={id}
                className="fc-chat-piece bg-base-100/60 rounded-field flex min-w-0 items-center gap-1.5 py-0.5 pr-0.5 pl-2 text-xs"
                data-testid="chat-queue-item"
                data-unsent={isUnsent ? "" : undefined}
              >
                <span
                  className="iconify lucide--clock size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span
                  className="min-w-0 flex-1 truncate"
                  data-testid="chat-queue-text"
                >
                  {text}
                </span>
                {isUnsent && (
                  <span
                    className="text-warning shrink-0"
                    data-testid="chat-queue-unsent"
                  >
                    {said.unsent}
                  </span>
                )}
                {files > 0 && (
                  <span
                    className="badge badge-ghost badge-xs shrink-0"
                    data-testid="chat-queue-files"
                  >
                    {said.files(files)}
                  </span>
                )}
                {(isUnsent || runId !== null) && (
                  <button
                    type="button"
                    // daisyUI takes the pointer from a button that is `aria-disabled`, and a press
                    // would fall through it and take the caret out of the box.
                    className={`btn btn-ghost btn-xs btn-circle shrink-0 ${isGoingBack ? "pointer-events-auto" : ""}`.trim()}
                    aria-label={isUnsent ? said.takeAway : said.takeBack}
                    aria-disabled={isGoingBack || undefined}
                    data-testid="chat-queue-remove"
                    onMouseDown={keepCaret}
                    onClick={() => {
                      if (isGoingBack) return;
                      if (runId === null) onTakeAway(id);
                      else onTakeBack(runId);
                    }}
                  >
                    <span
                      className="iconify lucide--x size-3"
                      aria-hidden="true"
                    />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {folded > 0 && (
            <button
              type="button"
              className="fc-chat-piece btn btn-ghost btn-xs self-start"
              aria-expanded={shown.isExpanded}
              data-testid="chat-queue-more"
              onMouseDown={keepCaret}
              onClick={() => setIsExpanded((before) => !before)}
            >
              {shown.isExpanded ? said.fewer : said.more(folded)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
