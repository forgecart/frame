import { createStore, type StoreApi } from "zustand";

import type { Chats, Origin } from "@frame/data/chat/chats.ts";
import {
  makeConversation,
  type Conversation,
} from "@frame/data/chat/conversation.ts";
import { MONTH_USED_UP } from "@frame/data/chat/end-words.ts";
import { makeSending, type Sending } from "@frame/data/chat/sending.ts";
import { beginThread } from "@frame/data/chat/thread.ts";
import { DataFault } from "@frame/data/fault.ts";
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
  /** The conversation can be left for an empty one: no answer is on its way, and no message waits or is unsent. */
  readonly canSwitch: boolean;
  /** The words of the messages that were refused, until they are taken; null while there are none. */
  readonly returned: string | null;
  /** The runs of the waiting messages that are being taken back. */
  readonly takingBack: ReadonlySet<string>;
  /** The sentence with which a message was refused because the month's work is used up; null once one is taken again. */
  readonly monthRefused: string | null;
}

export interface GlobalChatSession extends SessionView {
  /** Opens the conversation of the last page-load, once. While it is offline it tries again. */
  connect(): void;
  /** Sends a message. `origin` says where the person stood. Nothing while none can be sent. */
  send(text: string, origin: Origin): void;
  /** Stops the reply that is being written. */
  stop(): void;
  /** Takes the message back that waits for this run. Once: nothing while that is on its way. */
  takeBack(runId: string): void;
  /** Takes a message away that the engine has not answered. */
  takeAway(id: string): void;
  /** Whether a message that is gone was taken back, and not begun. */
  wasTakenBack(id: string): boolean;
  /** Whether a message was said at its press: then its errand tells of it. */
  wasSaid(id: string): boolean;
  /**
   * Leaves the conversation where it is for an empty one, which its first message makes. Nothing
   * while an answer is on its way or a message waits.
   */
  startNew(): void;
  /**
   * Deletes the conversation for good, also while an answer is on its way, and leaves it for an empty
   * one. What is unsent in it goes with it. Once: nothing while that is on its way. Where it could not
   * be deleted it stays, and the reason is told.
   */
  deleteOpen(): void;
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
  canSwitch: true,
  returned: null,
  takingBack: new Set(),
  monthRefused: null,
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
        takeBack() {},
        takeAway() {},
        wasTakenBack: () => false,
        wasSaid: () => false,
        startNew() {},
        deleteOpen() {},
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
    /** The messages that were said at their press. */
    const said = new Set<string>();
    /** The messages that were taken back or away, and did not begin. */
    const taken = new Set<string>();
    /** The conversations that are being deleted. */
    const deleting = new Set<string>();
    /** Nobody answered the message that was taken away, and nobody was heard since. */
    let isUnheard = false;

    const conversation = makeConversation(chats, {
      heard(news, before, after) {
        isUnheard = false;
        if (news.kind === "row" && news.row.kind === "person") {
          const { id, takenBack } = news.row;
          if (takenBack) {
            taken.add(id);
            withdraw(id);
          } else taken.delete(id);
        }
        for (const { id } of before.waiting) {
          if (after.waiting.some((each) => each.id === id)) continue;
          // It had its turn before the engine could take it back.
          if (after.working?.messageId === id) taken.delete(id);
          else if (taken.has(id)) withdraw(id);
        }
        hears(ear.hear(news, before, after));
        if (news.kind !== "unknown")
          lastPlace = Math.max(lastPlace, news.lastPlace);
        if (news.kind === "row" && news.row.kind === "person") {
          const { id } = news.row;
          if (sending.getState().unsent.some((each) => each.id === id))
            set({ monthRefused: null });
          sending.getState().arrived(id);
        }
        const { working } = after;
        if (working !== null && working.messageId === toStop) {
          toStop = null;
          void stopRun(working.id);
        }
        update();
      },
      gone(id) {
        // That it is gone can be heard before the answer to its deleting.
        if (deleting.has(id)) {
          leaveDeleted(id);
          return;
        }
        leave();
        update();
      },
    });

    const asked: Parameters<typeof makeSending>[0] = {
      create: (id) => chats.create(id),
      async send(message) {
        const answer = await chats.send(message);
        set({ monthRefused: null });
        return answer;
      },
      stop: (id) => chats.stop(id),
    };
    const sending = makeSending(asked, {
      made(threadId) {
        // Another conversation was begun meanwhile.
        if (threadId !== unmade) return;
        unmade = null;
        given.storage.setItem(SESSION_STORAGE_KEY, threadId);
        conversation.getState().began(threadId);
        update();
      },
      refused({ id, text }, fault) {
        withdraw(id);
        if (toStop === id) toStop = null;
        const { returned } = get();
        set({ returned: returned === null ? text : `${returned}\n\n${text}` });
        if (fault.code === MONTH_USED_UP) set({ monthRefused: textOf(fault) });
        // Whose session has ended is led to the sign-in, and needs no sentence for each message.
        if (fault.kind !== "refused") given.tell(textOf(fault));
        isUnheard = false;
        update();
      },
    });

    /** The line of a message that is not begun is said no more. */
    function withdraw(id: string): void {
      if (ear.forget(id)) hears([{ kind: "withdrawn", entryId: id }]);
    }

    /** Forgets the conversation that was open, on this page and for the next one. */
    function leave(): void {
      given.storage.removeItem(SESSION_STORAGE_KEY);
      ear = makeEar();
      lastPlace = 0;
      toStop = null;
      hears([{ kind: "ended", ending: "left" }]);
    }

    /** Leaves the conversation for an empty one. */
    function beginEmpty(): void {
      unmade = null;
      isUnheard = false;
      leave();
      conversation.getState().open(null);
      update();
    }

    /** Leaves a conversation that was deleted for an empty one. What is unsent in it goes with it. */
    function leaveDeleted(threadId: string): void {
      for (const message of sending.getState().unsent)
        if (message.threadId === threadId) takeAway(message.id);
      beginEmpty();
    }

    /** Whether the conversation cannot be left: an answer is on its way, or a message waits or is unsent. */
    function isBusy(isStreaming: boolean): boolean {
      const { thread } = conversation.getState();
      return (
        isStreaming ||
        thread.working !== null ||
        thread.waiting.length > 0 ||
        sending.getState().unsent.length > 0
      );
    }

    function hears(changes: readonly ChatLiveChange[]): void {
      if (changes.length > 0) given.hears(changes);
    }

    /** Works out what is read, from the two stores. */
    function update(): void {
      const { thread, connection, fault } = conversation.getState();
      const { unsent, lost: isUnanswered } = sending.getState();
      const lost = isUnanswered || isUnheard;
      const { takingBack } = get();
      const stillGoing = [...takingBack].filter((runId) =>
        thread.waiting.some((each) => each.runId === runId),
      );
      const offline = connection === "lost" || lost || fault !== null;
      const isAnswering =
        thread.working !== null ||
        unsent.length > 0 ||
        (thread.place < lastPlace && get().streaming);
      const streaming = isAnswering && !offline;
      set({
        thread,
        connection: lost ? "lost" : connection,
        fault,
        unsent,
        streaming,
        offline,
        readOnly: thread.thread?.state === "archived",
        ready: isConnected && !offline && (thread.id === null || thread.isRead),
        canSwitch: !isBusy(streaming),
        takingBack:
          stillGoing.length === takingBack.size
            ? takingBack
            : new Set(stillGoing),
      });
    }

    async function stopRun(id: string): Promise<void> {
      try {
        await chats?.stop(id);
      } catch {
        if (!hasEnded) given.tell(STOP_FAILED_NOTICE);
      }
    }

    async function takeBack(runId: string): Promise<void> {
      const { waiting } = conversation.getState().thread;
      const message = waiting.find((each) => each.runId === runId);
      if (message === undefined || get().takingBack.has(runId)) return;
      taken.add(message.id);
      if (toStop === message.id) toStop = null;
      set({ takingBack: new Set([...get().takingBack, runId]) });
      try {
        await chats?.stop(runId);
      } catch (fault) {
        const { takingBack } = get();
        // What is gone was taken back, also where only the answer to it was lost.
        const isGone = !takingBack.has(runId) && taken.has(message.id);
        if (hasEnded || isGone) return;
        taken.delete(message.id);
        set({
          takingBack: new Set([...takingBack].filter((each) => each !== runId)),
        });
        given.tell(textOf(fault));
      }
    }

    function takeAway(id: string): void {
      const { unsent, lost } = sending.getState();
      if (!unsent.some((each) => each.id === id)) return;
      taken.add(id);
      if (toStop === id) toStop = null;
      withdraw(id);
      // The message goes, and the connection is no better for it.
      isUnheard ||= lost;
      sending.getState().takeAway(id);
    }

    async function deleteOpen(): Promise<void> {
      const { id } = conversation.getState().thread;
      if (id === null || deleting.has(id)) return;
      deleting.add(id);
      try {
        await chats?.remove(id);
      } catch (fault) {
        const isGone =
          fault instanceof DataFault && fault.code === "chat.not_found";
        if (!isGone) {
          if (!hasEnded) given.tell(textOf(fault));
          return;
        }
      } finally {
        deleting.delete(id);
      }
      // Another conversation may be open by now.
      if (hasEnded || conversation.getState().thread.id !== id) return;
      leaveDeleted(id);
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
          isUnheard = false;
          conversation.getState().retry();
          sending.getState().retry();
          update();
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
          said.add(id);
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
      takeBack(runId) {
        void takeBack(runId);
      },
      takeAway,
      wasTakenBack: (id) => taken.has(id),
      wasSaid: (id) => said.has(id),
      startNew() {
        if (!isBusy(get().streaming)) beginEmpty();
      },
      deleteOpen() {
        void deleteOpen();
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
