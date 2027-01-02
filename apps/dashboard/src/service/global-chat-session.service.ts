import { createStore, type StoreApi } from "zustand";

import type { Chats, Origin } from "@frame/data/chat/chats.ts";
import {
  makeConversation,
  type Conversation,
} from "@frame/data/chat/conversation.ts";
import { makeSending, type Sending } from "@frame/data/chat/sending.ts";
import { beginThread } from "@frame/data/chat/thread.ts";
import { textOf } from "@frame/data/service/error-message.service.ts";

import { NO_CHAT_CONTEXT } from "../type/chat-context.types.ts";
import type { ChatLiveChange } from "../type/chat-live.types.ts";
import { makeEar } from "../util/chat-heard.util.ts";

/** localStorage key holding the id of the conversation across page reloads. */
const SESSION_STORAGE_KEY = "__FORGECART_GLOBAL_CHAT_SESSION__";
/** Said when the request to stop a reply did not get through; the reply is still being written. */
const STOP_FAILED_NOTICE = "Could not stop the reply — it is still running.";

/** What is read of the open conversation. */
interface SessionView
  extends
    Pick<Conversation, "thread" | "connection" | "fault">,
    Pick<Sending, "unsent"> {
  /** A reply is being written, or a message waits for its first answer. */
  readonly streaming: boolean;
  /** The engine is out of reach, or the conversation ended for this page. */
  readonly offline: boolean;
  /** The conversation was put aside: it is there to be read, and takes no message. */
  readonly readOnly: boolean;
  /** A message can be sent. */
  readonly ready: boolean;
  /** The words of the messages that were refused, until they are taken; null while there are none. */
  readonly returned: string | null;
}

export interface GlobalChatSession extends SessionView {
  /** Opens the conversation of the last page-load, once. While it is offline it tries again. */
  connect(): void;
  /** Sends a message. `origin` says where the person stood. Nothing while none can be sent. */
  send(text: string, origin: Origin): void;
  /** Stops the reply that is being written. */
  stop(): void;
  /** The words of the refused messages, for whoever puts them back into the box. */
  takeReturned(): string | null;
  /** The page is gone: nothing is heard or sent any more, and no timer is left. */
  end(): void;
}

const NOTHING: SessionView = {
  thread: beginThread(null),
  connection: "none",
  fault: null,
  unsent: [],
  streaming: false,
  offline: false,
  readOnly: false,
  ready: false,
  returned: null,
};

/**
 * THE CONVERSATION OF AN OPEN PAGE. It joins what is heard of it with what is sent
 * to it, and says what happens in it, one change after the other (`hears`). What was
 * said before the page was opened is no part of that.
 *
 * The changes of a piece of news are told first, and only then `streaming` changes:
 * whoever closes an answer with it has all of its lines by then.
 *
 * With `chats` null there is nobody to talk to, and it is never `ready`.
 */
export function createGlobalChatSession(
  chats: Chats | null,
  given: {
    readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
    /** Makes the id of a message and of a conversation. */
    newId(): string;
    /** Shows a sentence about something that went wrong. */
    tell(sentence: string): void;
    /** What happened in the conversation, in order. */
    hears(changes: readonly ChatLiveChange[]): void;
  },
): StoreApi<GlobalChatSession> {
  return createStore<GlobalChatSession>()((set, get) => {
    if (chats === null)
      return {
        ...NOTHING,
        connect() {},
        send() {},
        stop() {},
        takeReturned: () => null,
        end() {},
      };

    let ear = makeEar();
    let isConnected = false;
    let hasEnded = false;
    /** The id of a conversation that its first message has not made yet. */
    let unmade: string | null = null;
    /** The message whose run is stopped as soon as it works. */
    let toStop: string | null = null;
    /** The highest place of the open conversation that was told of. After a break its rows are still on their way. */
    let lastPlace = 0;

    const conversation = makeConversation(chats, {
      heard(news, before, after) {
        hears(ear.hear(news, before, after));
        if (news.kind !== "unknown")
          lastPlace = Math.max(lastPlace, news.lastPlace);
        if (news.kind === "row" && news.row.kind === "person")
          sending.getState().arrived(news.row.id);
        const { working } = after;
        if (working !== null && working.messageId === toStop) {
          toStop = null;
          void stopRun(working.id);
        }
        update();
      },
      gone() {
        given.storage.removeItem(SESSION_STORAGE_KEY);
        ear = makeEar();
        lastPlace = 0;
        toStop = null;
        hears([{ kind: "ended", ending: "left" }]);
        update();
      },
    });

    const sending = makeSending(chats, {
      made(threadId) {
        unmade = null;
        given.storage.setItem(SESSION_STORAGE_KEY, threadId);
        conversation.getState().began(threadId);
        update();
      },
      refused({ id, text }, fault) {
        if (ear.forget(id)) hears([{ kind: "withdrawn", entryId: id }]);
        if (toStop === id) toStop = null;
        const { returned } = get();
        set({ returned: returned === null ? text : `${returned}\n\n${text}` });
        // Whose session has ended is led to the sign-in, and needs no sentence for each message.
        if (fault.kind !== "refused") given.tell(textOf(fault));
      },
    });

    function hears(changes: readonly ChatLiveChange[]): void {
      if (changes.length > 0) given.hears(changes);
    }

    /** Works out what is read, from the two stores. */
    function update(): void {
      const { thread, connection, fault } = conversation.getState();
      const { unsent, lost } = sending.getState();
      const offline = connection === "lost" || lost || fault !== null;
      const isAnswering =
        thread.working !== null ||
        unsent.length > 0 ||
        (thread.place < lastPlace && get().streaming);
      set({
        thread,
        connection: lost ? "lost" : connection,
        fault,
        unsent,
        streaming: isAnswering && !offline,
        offline,
        readOnly: thread.thread?.state === "archived",
        ready: isConnected && !offline && (thread.id === null || thread.isRead),
      });
    }

    async function stopRun(id: string): Promise<void> {
      try {
        await chats?.stop(id);
      } catch {
        if (!hasEnded) given.tell(STOP_FAILED_NOTICE);
      }
    }

    // Of its news the conversation tells by `heard`: read off the store they would come before their changes.
    const stopListening = [
      conversation.subscribe((now, before) => {
        if (now.connection !== before.connection || now.fault !== before.fault)
          update();
      }),
      sending.subscribe(update),
    ];

    return {
      ...NOTHING,
      connect() {
        if (isConnected) {
          if (!get().offline) return;
          conversation.getState().retry();
          sending.getState().retry();
          return;
        }
        isConnected = true;
        const id = given.storage.getItem(SESSION_STORAGE_KEY);
        if (id !== null) conversation.getState().open(id);
        update();
      },
      send(text, origin) {
        const words = text.trim();
        const { ready, readOnly } = get();
        if (words === "" || !ready || readOnly) return;
        const { thread } = conversation.getState();
        const isFirst = thread.id === null;
        const threadId = thread.id ?? (unmade ??= given.newId());
        const id = given.newId();
        const isAhead =
          thread.working !== null ||
          thread.waiting.length > 0 ||
          sending.getState().unsent.length > 0;
        if (!isAhead) {
          ear.sent(id);
          const line = {
            entryId: id,
            text: words,
            attachments: [],
            context: NO_CHAT_CONTEXT,
            at: Date.now(),
          };
          hears([{ kind: "said", line, origin: "typed" }]);
        }
        sending
          .getState()
          .press({ id, threadId, text: words, pictures: [], origin }, isFirst);
      },
      stop() {
        if (!get().streaming) return;
        const { working } = conversation.getState().thread;
        if (working === null) toStop = get().unsent.at(0)?.id ?? null;
        else void stopRun(working.id);
      },
      takeReturned() {
        const { returned } = get();
        set({ returned: null });
        return returned;
      },
      end() {
        hasEnded = true;
        for (const stop of stopListening) stop();
        conversation.getState().end();
        sending.getState().end();
      },
    };
  });
}
