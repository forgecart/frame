import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import { loadFailureTextOf, textOf } from "../service/error-message.service.ts";
import type { Chats, Thread, ThreadList } from "./chats.ts";

/** How many conversations one page has. */
const PAGE_SIZE = 20;

export interface Threads {
  readonly threads: readonly Thread[];
  /** How many there are in this state at the engine. */
  readonly total: number;
  /** Which of the two lists is shown. */
  readonly state: Thread["state"];
  readonly loading: boolean;
  /** Why the newest reading failed; null from the next one on. */
  readonly fault: DataFault | null;
  /** The conversations with a call on its way. */
  readonly acting: ReadonlySet<string>;
  /** Reads the first page. It takes the place of what is shown. */
  load(): void;
  /** Reads on below what is shown, until all of them are. */
  more(): void;
  /** Goes to the other list and reads its first page. */
  show(state: Thread["state"]): void;
  /** Puts a conversation aside and says whether that was done. */
  archive(id: string): Promise<boolean>;
  /** Deletes a conversation and says whether it is gone. */
  remove(id: string): Promise<boolean>;
  /** Another person signs in: nothing is asked any more, and nothing changes. */
  end(): void;
}

/** Asks for one page of the list that is shown. */
type Ask = (page: number) => Promise<ThreadList>;

/**
 * The conversations of a shop, the newest activity first. They are read a page at a
 * time, when somebody asks for it and after an act, and never by themselves.
 *
 * The engine counts in pages, and a conversation in which something is said goes to
 * the top and moves the others down. So what a page brings is joined by the ids: each
 * conversation stands in the list once, and one that moved is fetched from the top.
 */
export function makeThreads(
  chats: Pick<Chats, "list" | "archive" | "remove">,
  given: {
    /** Shows a sentence to the person. */
    tell(sentence: string): void;
    /** A conversation is deleted: whoever has it open lets it go. */
    gone(id: string): void;
  },
): StoreApi<Threads> {
  /** The newest reading, also when it is over; undefined until one has begun. */
  let reading: AbortController | undefined;
  let ended = false;

  return createStore<Threads>()((set, get) => {
    /** Runs one reading, which ends the one before. `first` changes at its begin, the list at its end. */
    async function read(
      gather: (ask: Ask) => Promise<ThreadList>,
      first: Partial<Threads> = {},
    ): Promise<void> {
      if (ended) return;
      reading?.abort();
      const own = new AbortController();
      const { signal } = own;
      reading = own;
      set({ ...first, loading: true, fault: null });
      try {
        const { threads, total } = await gather(async (page) => {
          signal.throwIfAborted();
          const { state } = get();
          return chats.list({ state, page, size: PAGE_SIZE }, signal);
        });
        if (!signal.aborted) set({ threads, total, loading: false });
      } catch (thrown) {
        if (signal.aborted) return;
        const fault = faultOf(thrown);
        set({ loading: false, fault });
        if (get().threads.length > 0 && fault.kind !== "refused")
          given.tell(loadFailureTextOf(fault));
      }
    }

    /** Reads the first page and puts it over `threads`. */
    async function readOver(
      ask: Ask,
      threads: readonly Thread[],
    ): Promise<ThreadList> {
      const top = await ask(1);
      return { threads: putOver(threads, top.threads), total: top.total };
    }

    /** Reads on from the page on which the first missing one stands, until a page brings a new one. */
    async function readOn(ask: Ask): Promise<ThreadList> {
      let { threads } = get();
      const shown = threads.length;
      for (let page = Math.floor(shown / PAGE_SIZE) + 1; ; page += 1) {
        const next = await ask(page);
        threads = putBelow(threads, next.threads);
        const { total } = next;
        if (threads.length > shown) return { threads, total };
        // A full page without a new one: the pages have moved meanwhile.
        if (next.threads.length >= PAGE_SIZE) continue;
        // Something was said in a missing one, so it stands at the top now.
        if (shown < total) return readOver(ask, threads);
        return { threads, total };
      }
    }

    /** The call about a conversation is answered. Where it `leaves`, it goes out of the list. */
    function settle(id: string, leaves: boolean): void {
      const { acting, threads, total } = get();
      const left = leaves ? threads.filter((each) => each.id !== id) : threads;
      set({
        acting: new Set([...acting].filter((each) => each !== id)),
        ...(left.length < threads.length && {
          threads: left,
          total: total - 1,
        }),
      });
    }

    /** Runs one act on a conversation, and `done` once it is answered. False when it was not done. */
    async function act(
      id: string,
      call: () => Promise<unknown>,
      done: () => void,
    ): Promise<boolean> {
      if (ended || get().acting.has(id)) return false;
      set({ acting: new Set([...get().acting, id]) });
      try {
        await call();
      } catch (fault) {
        if (ended) return false;
        settle(id, false);
        if (!(fault instanceof DataFault && fault.kind === "refused"))
          given.tell(textOf(fault));
        return false;
      }
      if (ended) return false;
      done();
      // The pages have moved by one. Where nothing was read, nobody looks at a list.
      if (reading !== undefined)
        void read((ask) => readOver(ask, get().threads));
      return true;
    }

    return {
      threads: [],
      total: 0,
      state: "open",
      loading: false,
      fault: null,
      acting: new Set(),
      load: () => void read((ask) => ask(1)),
      more() {
        const { loading, threads, total } = get();
        if (!loading && threads.length < total) void read(readOn);
      },
      show(state) {
        if (state !== get().state)
          void read((ask) => ask(1), { state, threads: [], total: 0 });
      },
      archive: (id) =>
        act(
          id,
          () => chats.archive(id),
          // Among those that were put aside it has its place, so there it stays.
          () => settle(id, get().state === "open"),
        ),
      remove: (id) =>
        act(
          id,
          () => removeOnce(chats, id),
          () => {
            settle(id, true);
            given.gone(id);
          },
        ),
      end() {
        ended = true;
        reading?.abort();
        if (get().loading) set({ loading: false });
      },
    };
  });
}

/** Deletes a conversation. One that is gone already is what was asked for. */
async function removeOnce(
  chats: Pick<Chats, "remove">,
  id: string,
): Promise<void> {
  try {
    await chats.remove(id);
  } catch (fault) {
    if (!(fault instanceof DataFault && fault.code === "chat.not_found"))
      throw fault;
  }
}

/** What was thrown, as a fault. What is none reads as no answer, as in every list that fails. */
function faultOf(thrown: unknown): DataFault {
  if (thrown instanceof DataFault) return thrown;
  return new DataFault({ code: "unavailable", kind: "no-answer" });
}

/** Those of `next` that are missing go below. One that is there keeps its place and gets its newer fields. */
function putBelow(
  threads: readonly Thread[],
  next: readonly Thread[],
): readonly Thread[] {
  const known = new Map(threads.map((each) => [each.id, each]));
  for (const each of next) known.set(each.id, each);
  return [...known.values()];
}

/** First those of the top, then the others in their order. */
function putOver(
  threads: readonly Thread[],
  top: readonly Thread[],
): readonly Thread[] {
  const ids = new Set(top.map((each) => each.id));
  return [...top, ...threads.filter((each) => !ids.has(each.id))];
}
