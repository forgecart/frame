"use client";

import { useWords } from "@frame/ui/words/words.ts";

import { useLeaving } from "../../util/leaving.ts";
import { words } from "./words.ts";

interface ChatArchivedLineProps {
  /** The open conversation is archived. Without it the line goes with its last movement. */
  isShown: boolean;
  /** The person leaves it where it is, for a new conversation. */
  onLeft: () => void;
}

/**
 * Over the closed box: the conversation that is open is archived, and the way out of it.
 * Its button never takes the caret out of the box.
 */
export function ChatArchivedLine({ isShown, onLeft }: ChatArchivedLineProps) {
  const said = useWords(words);
  const { shown, isLeaving, leavingRef } = useLeaving(isShown ? true : null);
  if (shown === null) return null;

  return (
    <div
      ref={leavingRef}
      className={`fc-chat-piece text-base-content/70 flex items-center gap-2 text-xs ${isLeaving ? "fc-chat-piece-out" : ""}`.trim()}
      role="status"
      data-testid="chat-archived-line"
    >
      <span
        className="iconify lucide--archive size-4 shrink-0"
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1">{said.archived}</p>
      <button
        type="button"
        className="btn btn-ghost btn-xs shrink-0"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onLeft}
      >
        {said.newChat}
      </button>
    </div>
  );
}
