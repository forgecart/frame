import { DataFault } from "../fault.ts";

const NOT_ALLOWED = "You do not have permission to perform this action.";

/** What a person reads for a code of the engine when the answer has no words of its own. */
const sentences: ReadonlyMap<string, string> = new Map([
  ["identity.unauthenticated", "Please log in to continue."],
  ["identity.denied", NOT_ALLOWED],
  ["identity.not_a_member", NOT_ALLOWED],
  ["identity.our_address_only", NOT_ALLOWED],
  ["identity.people_only", NOT_ALLOWED],
]);

/**
 * What a failed read says under its title when the failure is not the server's
 * own answer: the one sentence every list, settings page and detail page uses.
 */
const NO_ANSWER_DESCRIPTION = "Check your connection, then try again.";

const UNEXPECTED = "An unexpected error occurred. Please try again.";

/** What a person reads about a call that failed. */
export function textOf(fault: unknown): string {
  if (!(fault instanceof DataFault)) return UNEXPECTED;
  if (fault.kind === "no-answer") return NO_ANSWER_DESCRIPTION;
  if (fault.text && fault.text !== fault.code) return fault.text;
  const sentence = sentences.get(fault.code);
  if (sentence !== undefined) return sentence;
  // Every code of the engine has a dot in it, and no person reads one.
  if (fault.code.includes(".")) return UNEXPECTED;
  return fault.code.replace(/_/g, " ").toLowerCase();
}

/**
 * The line under a load-failure card's title. A refusal the server answered
 * with reads as its message. Anything else is the transport's, whose words
 * ("websocket timeout") mean nothing to a merchant: it reads as the one fixed
 * sentence, the same on every page.
 */
export function loadFailureTextOf(fault: unknown): string {
  if (!(fault instanceof DataFault)) return NO_ANSWER_DESCRIPTION;
  return textOf(fault);
}
