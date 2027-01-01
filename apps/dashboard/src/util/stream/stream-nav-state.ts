/**
 * WHAT THE STREAM WRITES INTO, AND READS FROM, A NAVIGATION'S STATE — the two
 * keys in one place, so whoever starts a navigation and the stream that reads
 * it cannot drift apart.
 *
 * They ride the browser's history entry (`history.state`), next to whatever
 * else is kept there.
 */

/** The key a history entry carries the id of the turn it belongs to under. */
const TURN_STAMP = "fcTurn";

/** The key a navigation's state carries when an assistant's answer opened the page. */
const ANSWER_FLAG = "fcAnswer";

/**
 * The state of a navigation the assistant's answer starts: the page it opens
 * is always a NEW turn under the answer, never a walk back to an older turn of
 * the same page.
 */
export const ANSWER_NAVIGATION_STATE: Readonly<Record<string, unknown>> = {
  [ANSWER_FLAG]: true,
};

/** Whether an assistant's answer started the navigation that carries `state`. */
export function isAnswerNavigation(state: unknown): boolean {
  if (typeof state !== "object" || state === null) return false;
  return Reflect.get(state, ANSWER_FLAG) === true;
}

/** The turn a history entry belongs to; `null` for an entry the stream never stamped. */
export function turnStampOf(state: unknown): string | null {
  if (typeof state !== "object" || state === null) return null;
  const value: unknown = Reflect.get(state, TURN_STAMP);
  return typeof value === "string" ? value : null;
}

/** `state` as it stands, now belonging to `turnId` — everything else it carries is kept. */
export function withTurnStamp(
  state: unknown,
  turnId: string,
): Record<string, unknown> {
  const kept = typeof state === "object" && state !== null ? state : {};
  return { ...kept, [TURN_STAMP]: turnId };
}
