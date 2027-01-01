"use client";

import type { ChatActivityStripView } from "../../type/workspace-busy.types.ts";
import { useLeaving } from "../../util/leaving.ts";

/**
 * The strip over the box that says why the first message waits. To wait is a state and no
 * error, so it is told politely. Presentation only: the view comes with its whole sentence.
 * Without one the strip goes with its last movement.
 */
export function ChatActivityStrip({
  view,
}: {
  view: ChatActivityStripView | null;
}) {
  const { shown, isLeaving, leavingRef } = useLeaving(view?.text ?? null);
  if (shown === null) return null;

  return (
    <div
      ref={leavingRef}
      className={`block ${isLeaving ? "fc-chat-pieces-out" : ""}`.trim()}
    >
      <div
        role="status"
        aria-live="polite"
        data-testid="chat-activity-strip"
        data-kind="waiting"
        className="fc-chat-piece bg-warning/10 flex items-center gap-2 rounded-md px-3 py-1.5 text-xs"
      >
        <span
          className="iconify lucide--loader-circle text-warning size-3.5 shrink-0 animate-spin"
          aria-hidden="true"
        />
        <span className="text-base-content/70 min-w-0 flex-1">{shown}</span>
      </div>
    </div>
  );
}
