import {
  endWordsOf,
  MONTH_USED_UP,
  nextMonthOf,
} from "@frame/data/chat/end-words.ts";
import type { ThreadState } from "@frame/data/chat/thread.ts";

/** Why nothing goes on in a conversation, as one sentence. */
export interface OfflineLine {
  readonly words: string;
  /** The person can try again. */
  readonly mayRetry: boolean;
}

/**
 * Why nothing can be said to the assistant, or `null` where nothing is to be said. Of several
 * reasons the most important one is given: the missing right, then the deleted conversation,
 * the connection, and the month whose work is used up. Pure: the time is handed in.
 */
export function chatOfflineLine({
  connection,
  faultCode,
  thread,
  monthRefused,
  now,
}: {
  /** `lost`: it has not stood for 3 seconds. Before that it is `waiting`. */
  connection: "none" | "following" | "waiting" | "lost";
  /** The code with which the conversation ended for this page; null while it has not. */
  faultCode: string | null;
  thread: ThreadState;
  /** The sentence with which a message was refused because the month is used up; null without one. */
  monthRefused: string | null;
  now: Date;
}): OfflineLine | null {
  if (faultCode === "identity.denied")
    return lineOf("You don't have permission to use the assistant.");
  if (faultCode === "chat.not_found")
    return lineOf("This conversation was deleted.");

  const isWorking = thread.working !== null;
  if (connection === "lost")
    return {
      words: isWorking
        ? "No connection — trying again. The assistant goes on working."
        : "No connection — trying again.",
      mayRetry: true,
    };
  if (isWorking || thread.waiting.length > 0) return null;

  const words = monthWords(thread, now) ?? monthRefused;
  return words === null ? null : lineOf(words);
}

function lineOf(words: string): OfflineLine {
  return { words, mayRetry: false };
}

/** What is said of a run that ended because the month's work is used up, until the next month has begun. */
function monthWords({ last }: ThreadState, now: Date): string | null {
  if (last === null || last.endCode !== MONTH_USED_UP) return null;
  const { state, endCode: code, endAt } = last;
  if (endAt !== null && now >= nextMonthOf(endAt)) return null;
  return endWordsOf({ state, code, endAt });
}
