import type { Wait } from "@frame/data/chat/chats.ts";

/**
 * WHAT IS SAID OF THE MESSAGES THAT WAIT — the head line of their tray, why the first one
 * waits and the line a screen reader is told. Pure: the same queue always reads the same.
 */

/** The tray's head line: how many wait and when they go; `null` while none does. */
export function queueHeadLine({
  waiting,
  hasReason,
  isStopping,
}: {
  /** How many wait at the engine. */
  waiting: number;
  /** Another line says why the first one waits. */
  hasReason: boolean;
  /** The work that runs is being stopped. */
  isStopping: boolean;
}): string | null {
  if (waiting === 0) return null;
  if (isStopping) return `${waiting} waiting — they go on after this.`;
  if (hasReason) return `Queued · ${waiting}`;
  return `Queued · ${waiting} — sends when the assistant finishes`;
}

/** Why the first message waits, with the number of requests that come before it; `null` where nothing is to be said. */
export function waitWords(wait: Wait, earlier: number): string | null {
  switch (wait) {
    case "none":
      return null;
    case "other-run":
      return earlier > 1
        ? `Waiting — ${earlier} other requests of your store come first.`
        : "Waiting — the assistant finishes another request of your store first.";
    case "workspace":
      return "Waiting — your workspace and the assistant are getting ready.";
  }
}

/**
 * What changed between the ids that waited and those that wait, as words — or `null` when
 * nothing worth saying did. `wasTakenBack` says of one that left whether it was taken back:
 * such a one was not sent.
 */
export function queueAnnouncement(
  before: readonly string[],
  after: readonly string[],
  wasTakenBack: (id: string) => boolean,
): string | null {
  if (after.length > before.length)
    return `Message queued, ${after.length} waiting`;
  if (after.length === before.length) return null;
  const isRemoved = before.some(
    (id) => !after.includes(id) && wasTakenBack(id),
  );
  return isRemoved ? "Queued message removed" : "Queued message sent";
}
