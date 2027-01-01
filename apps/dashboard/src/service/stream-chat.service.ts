"use client";

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useStore, type StoreApi } from "zustand";

import type { Chats } from "@frame/data/chat/chats.ts";
import { localStorageService } from "@frame/ui/service/local-storage.service.ts";
import { useToast } from "@frame/ui/service/toast.service.ts";
import { randomUuid } from "@frame/ui/util/secure-context.util.ts";

import { useChats } from "../data/chats-source.ts";
import type { ChatLiveChange } from "../type/chat-live.types.ts";
import { createErrandStore, type ErrandStore } from "./errand.service.ts";
import {
  createGlobalChatSession,
  type GlobalChatSession,
} from "./global-chat-session.service.ts";
import { useStreamLayout } from "./stream-layout.service.ts";
import { useStreamStore, type StreamStore } from "./stream.service.ts";

/** How often the lines' ages are read again. */
const AGE_REFRESH_MS = 30_000;

interface StreamChat {
  readonly errand: StoreApi<ErrandStore>;
  readonly session: StoreApi<GlobalChatSession>;
  /** Nobody hears the conversation any more, and no timer is left. */
  end(): void;
}

/**
 * THE CONVERSATION AS IT IS HEARD — what the merchant says to the assistant and
 * what it answers, written down as errands: one begins with the merchant's line,
 * whether they just sent it or it waited, and is over with the turn's end.
 *
 * - while the session streams the reply to it and nothing of it arrived yet →
 *   an empty answer under it (the typing dots);
 * - every line of the reply → the answer, growing;
 * - the reply going out of hearing with no end said → nothing is being written,
 *   so the dots stop and an answer with no line goes — and a step in flight
 *   STAYS in flight: the turn runs on without this page;
 * - a line that was never taken → taken back.
 */
export function createStreamChat(
  chats: Chats | null,
  given: Omit<Parameters<typeof createGlobalChatSession>[1], "hears"> & {
    /** The list of the opened pages, where an errand is read in the end. */
    readonly stream: StoreApi<StreamStore>;
  },
): StreamChat {
  const store = createErrandStore(given.stream);
  const errand = store.getState;
  const session = createGlobalChatSession(chats, {
    ...given,
    hears: (changes) => changes.forEach(apply),
  });
  /** The merchant's line is out, and no line of its reply has arrived. */
  let awaiting = false;

  function awaitReply(): void {
    if (awaiting && session.getState().streaming)
      errand().awaitAnswer(Date.now());
  }

  function apply(change: ChatLiveChange): void {
    awaiting = change.kind === "said";
    switch (change.kind) {
      case "said":
        errand().begin(change.line, change.origin === "typed");
        awaitReply();
        return;
      case "answered":
        errand().answer(change.line, change.at);
        return;
      case "resolved":
        errand().settleTool(change.toolId, change.failed);
        return;
      case "withdrawn":
        errand().withdraw(change.entryId);
        // Another message may be on its way, so `streaming` does not take the empty answer with it.
        errand().settleAnswers();
        return;
      case "ended":
        errand().end(change.ending);
    }
  }

  const stopListening = session.subscribe((now, before) => {
    if (now.offline && !before.offline) errand().setOffline();
    if (now.streaming === before.streaming) return;
    errand().setStreaming(now.streaming);
    if (now.streaming) awaitReply();
    else errand().settleAnswers();
  });

  return {
    errand: store,
    session,
    end() {
      stopListening();
      session.getState().end();
      errand().dispose();
    },
  };
}

const StreamChatContext = createContext<StreamChat | null>(null);
const ChatNowContext = createContext<number | null>(null);

/**
 * Holds the one conversation of an open page, and ends it with the page. What was
 * done before is said no more once another page is opened.
 */
export function StreamChatProvider({ children }: { children?: ReactNode }) {
  const chats = useChats();
  const stream = useStreamStore();
  const toast = useToast();
  const { layout } = useStreamLayout();
  const [now, setNow] = useState(() => Date.now());
  const [{ chat, hold }] = useState(() => {
    const made = createStreamChat(chats, {
      stream,
      storage: localStorageService,
      newId: randomUuid,
      tell: (sentence) => toast.error(sentence),
    });
    return { chat: made, hold: holderOf(made) };
  });

  useEffect(() => hold(), [hold]);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), AGE_REFRESH_MS);
    return () => clearInterval(clock);
  }, []);

  useEffect(
    () => chat.errand.getState().setInColumn(layout !== "classic"),
    [chat, layout],
  );

  useEffect(
    () =>
      stream.subscribe((after, before) => {
        if (after.mounted !== before.mounted) chat.errand.getState().letGo();
      }),
    [chat, stream],
  );

  return createElement(
    StreamChatContext,
    { value: chat },
    createElement(ChatNowContext, { value: now }, children),
  );
}

/**
 * Ends the conversation when its page is gone. React takes a page down and puts it up
 * again at once while it is being developed, and that is no end: so it waits a moment.
 */
function holderOf(chat: StreamChat): () => () => void {
  let ends: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(ends);
    return () => {
      ends = setTimeout(() => chat.end());
    };
  };
}

function useStreamChat(): StreamChat {
  const chat = useContext(StreamChatContext);
  if (chat === null)
    throw new Error("The conversation needs a StreamChatProvider.");
  return chat;
}

/** The errand itself, for what changes it. What draws it asks `useErrand()`. */
export function useErrandStore(): StoreApi<ErrandStore> {
  return useStreamChat().errand;
}

/** What `select` takes from the errand: `useErrand((errand) => errand.tab)`. */
export function useErrand<T>(select: (errand: ErrandStore) => T): T {
  return useStore(useErrandStore(), select);
}

/** The conversation itself, for what changes it. What draws it asks `useChatSession()`. */
export function useChatSessionStore(): StoreApi<GlobalChatSession> {
  return useStreamChat().session;
}

/** What `select` takes from the conversation: `useChatSession((session) => session.streaming)`. */
export function useChatSession<T>(
  select: (session: GlobalChatSession) => T,
): T {
  return useStore(useChatSessionStore(), select);
}

/** The clock every line's age is read against — one tick for the whole column. */
export function useChatNow(): number {
  const now = useContext(ChatNowContext);
  if (now === null)
    throw new Error("The conversation needs a StreamChatProvider.");
  return now;
}
