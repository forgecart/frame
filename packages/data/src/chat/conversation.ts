import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import type { Chats, News } from "./chats.ts";
import {
  beginThread,
  placeOf,
  putOlder,
  takeNews,
  type ThreadState,
} from "./thread.ts";

/** How long the connection may be away before that is said. */
export const LOST_AFTER_MS = 3_000;

export interface Conversation {
  readonly thread: ThreadState;
  /** `none`: nobody is listened to. `waiting`: the connection does not stand, for less than 3 seconds. */
  readonly connection: "none" | "following" | "waiting" | "lost";
  /** Why it ended for this page; null while it has not. */
  readonly fault: DataFault | null;
  /** Another conversation; null is an empty one, and then nothing is called. */
  open(id: string | null): void;
  /** The first message has just made this conversation. */
  began(id: string): void;
  /** Connects anew, now. */
  retry(): void;
  /** Nothing is heard any more, and no timer is left. */
  end(): void;
}

/**
 * The conversation that is open. It is heard from the moment on in which it was
 * opened: what was said before is never asked for here. After a break `follow` asks
 * for the highest place that stands here and tells what came behind it.
 */
export function makeConversation(
  chats: Pick<Chats, "follow">,
  given: {
    /** Each piece of news, with the conversation before it and after it. */
    heard(news: News, before: ThreadState, after: ThreadState): void;
    /** The engine does not know this conversation any more. */
    gone(id: string): void;
  },
): StoreApi<Conversation> {
  /** The newest opening, also when it is over. Nothing counts that comes from one before it. */
  let following: AbortController | undefined;
  /** Runs from the moment on in which the connection went away. */
  let untilLost: ReturnType<typeof setTimeout> | undefined;

  function leave(): void {
    following?.abort();
    clearTimeout(untilLost);
  }

  return createStore<Conversation>()((set, get) => {
    function countUntilLost(): void {
      untilLost = setTimeout(() => set({ connection: "lost" }), LOST_AFTER_MS);
    }

    /** Puts this conversation in and follows it, where it is not an empty one. */
    function begin(thread: ThreadState): void {
      leave();
      if (thread.id === null) {
        set({ thread, connection: "none", fault: null });
        return;
      }
      const own = new AbortController();
      following = own;
      countUntilLost();
      set({ thread, connection: "waiting", fault: null });
      void follow(thread.id, own.signal);
    }

    async function follow(id: string, signal: AbortSignal): Promise<void> {
      try {
        await chats.follow(
          id,
          {
            place: () => (signal.aborted ? null : placeOf(get().thread)),
            news(news) {
              if (!signal.aborted) take(news);
            },
            standing(how) {
              if (!signal.aborted) stand(how);
            },
          },
          signal,
        );
      } catch (thrown) {
        if (signal.aborted) return;
        leave();
        const fault = faultOf(thrown);
        if (fault.code !== "chat.not_found") {
          set({ connection: "none", fault });
          return;
        }
        begin(beginThread(null));
        given.gone(id);
      }
    }

    function take(news: News): void {
      const before = get().thread;
      const taken = takeNews(before, news);
      // From the first standing on it counts as read, so a break costs nothing.
      const after =
        news.kind === "standing" && !taken.isRead
          ? putOlder(taken, [], false)
          : taken;
      if (after !== before) set({ thread: after });
      given.heard(news, before, after);
    }

    function stand(how: "following" | "waiting"): void {
      if (how === "following") {
        clearTimeout(untilLost);
        set({ connection: "following" });
      } else if (get().connection === "following") {
        countUntilLost();
        set({ connection: "waiting" });
      }
    }

    return {
      thread: beginThread(null),
      connection: "none",
      fault: null,
      open: (id) => begin(beginThread(id)),
      // It is new, so all that is said in it stands behind the place 0.
      began: (id) => begin(putOlder(beginThread(id), [], true)),
      retry() {
        const { thread } = get();
        if (thread.id !== null) begin(thread);
      },
      end() {
        leave();
        set({ connection: "none" });
      },
    };
  });
}

/** What was thrown, as a fault. What is none reads as no answer. */
function faultOf(thrown: unknown): DataFault {
  if (thrown instanceof DataFault) return thrown;
  return new DataFault({ code: "unavailable", kind: "no-answer" });
}
