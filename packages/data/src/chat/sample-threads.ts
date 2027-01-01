import { DataFault } from "../fault.ts";
import { sampleAnswers } from "../person/sample.ts";
import type { Chats, Thread } from "./chats.ts";

/** The states in which the conversations of a shop can be seen with sample data. */
export const THREAD_SAMPLES = [
  /** Three that are open, one of them without a title, and one that was put aside. */
  "several",
  /** 47 that are open, which are three pages, and two that were put aside. */
  "many",
  "none",
  /** No call has an answer. */
  "failed",
  /** A reading never ends. */
  "silent",
  /** As `several`, and no conversation can be put aside or deleted. */
  "refused",
] as const;
export type ThreadSample = (typeof THREAD_SAMPLES)[number];

/** The time from which the ages are counted. The pictures are taken at it. */
const NOW = Date.parse("2026-06-01T12:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The conversation with this number, in which something was said last `age` ago. */
function thread(
  number: number,
  title: string,
  age: number,
  more: Partial<Thread> = {},
): Thread {
  return {
    id: `thread-${number}`,
    title,
    state: "open",
    byMemberId: "person-1",
    at: new Date(NOW - age),
    ...more,
  };
}

const SEVERAL: readonly Thread[] = [
  thread(1, "Make the title larger", 12 * MINUTE),
  thread(2, "Add a page that says who we are", 3 * HOUR, {
    byMemberId: "person-2",
  }),
  thread(3, "", 2 * DAY),
  thread(4, "Change the colour of the buttons", 9 * DAY, { state: "archived" }),
];

const MANY: readonly Thread[] = Array.from({ length: 49 }, (_, index) =>
  thread(index + 1, `Conversation ${index + 1}`, (index + 1) * HOUR, {
    state: index < 47 ? "open" : "archived",
  }),
);

/** What is there at first, the newest activity first. */
const THREADS: Record<ThreadSample, readonly Thread[]> = {
  several: SEVERAL,
  many: MANY,
  none: [],
  failed: [],
  silent: [],
  refused: SEVERAL,
};

/** Waits until `signal` ends, and fails then. */
function silence(signal: AbortSignal): Promise<never> {
  return new Promise((_, fail) => {
    const end = () =>
      fail(new DataFault({ code: "unavailable", kind: "no-answer" }));
    if (signal.aborted) end();
    else signal.addEventListener("abort", end, { once: true });
  });
}

/** Made-up conversations that stand as `name` says. The two acts change them, for these calls alone. */
export function sampleThreads(
  name: ThreadSample,
): Pick<Chats, "list" | "archive" | "remove"> {
  const { reach } = sampleAnswers(
    name === "failed" ? "no-answer" : "signed-in",
  );
  let threads = THREADS[name];

  /** The way to an act on this conversation. */
  async function reachThread(id: string): Promise<Thread> {
    await reach();
    if (name === "refused")
      throw new DataFault({
        code: "sample.refused",
        kind: "said-no",
        text: "The server said no.",
      });
    const found = threads.find((each) => each.id === id);
    if (found === undefined)
      throw new DataFault({ code: "chat.not_found", kind: "said-no" });
    return found;
  }

  return {
    async list({ state, page, size }, signal) {
      await reach();
      if (name === "silent") return silence(signal);
      const asked = threads.filter((each) => each.state === state);
      return {
        threads: asked.slice((page - 1) * size, page * size),
        total: asked.length,
      };
    },
    async archive(id) {
      const found = await reachThread(id);
      const aside: Thread = { ...found, state: "archived" };
      threads = threads.map((each) => (each === found ? aside : each));
      return aside;
    },
    async remove(id) {
      const found = await reachThread(id);
      threads = threads.filter((each) => each !== found);
    },
  };
}
