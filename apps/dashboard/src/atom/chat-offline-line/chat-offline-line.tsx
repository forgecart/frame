"use client";

import { useMemo } from "react";

import { useWords } from "@frame/ui/words/words.ts";

import type { OfflineLine } from "../../util/chat-offline-words.util.ts";
import { useLeaving } from "../../util/leaving.ts";
import { words } from "./words.ts";

interface ChatOfflineLineProps {
  /** Why the conversation cannot go on. Without it the line goes with its last movement. */
  line: OfflineLine | null;
  /** The button that tries again was pressed. */
  onRetry: () => void;
}

/**
 * Over the box: why nothing goes on, with a button where the person can try again. The button
 * never takes the caret out of the box.
 */
export function ChatOfflineLine({ line, onRetry }: ChatOfflineLineProps) {
  const said = useWords(words);
  const reason = line?.words ?? null;
  const mayRetry = line?.mayRetry ?? false;
  // One object, and the same one while it says the same: it is kept while the line goes.
  const now = useMemo(
    () => (reason === null ? null : { reason, mayRetry }),
    [reason, mayRetry],
  );
  const { shown, isLeaving, leavingRef } = useLeaving(now);
  if (shown === null) return null;

  return (
    <div
      ref={leavingRef}
      className={`fc-chat-piece text-base-content/70 flex items-center gap-2 text-xs ${isLeaving ? "fc-chat-piece-out" : ""}`.trim()}
      role="status"
      data-testid="command-bar-offline"
    >
      <span
        className="iconify lucide--unplug size-4 shrink-0"
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1">{shown.reason}</p>
      {shown.mayRetry && (
        <button
          type="button"
          className="btn btn-ghost btn-xs shrink-0"
          data-testid="command-bar-retry"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onRetry}
        >
          {said.retry}
        </button>
      )}
    </div>
  );
}
