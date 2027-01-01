import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import type { Chats, OutgoingMessage } from "./chats.ts";

/** How long a message without an answer waits before each new try, in milliseconds. */
const PAUSES: readonly number[] = [1_000, 2_000, 4_000, 8_000, 16_000];
/** How long it waits after those. */
const LONGEST_PAUSE = 30_000;
/** How long the first message goes without an answer before nobody seems to be there. */
const PATIENCE = 3_000;

export interface Sending {
  /** What the engine has not answered yet, in the order in which it was written. */
  readonly unsent: readonly OutgoingMessage[];
  /** The first of them has had no answer for 3 seconds. */
  readonly lost: boolean;
  /** `isFirst`: no message made its conversation yet, so this one does. */
  press(message: OutgoingMessage, isFirst: boolean): void;
  /** The conversation shows this message, so it has arrived. */
  arrived(id: string): void;
  /** The person wants it no more. */
  takeAway(id: string): void;
  /** Tries the first one again, now. */
  retry(): void;
  /** Another person signs in: nothing is sent any more, and no timer is left. */
  end(): void;
}

/** The message that has its turn. */
interface Turn {
  readonly message: OutgoingMessage;
  /** The number of its newest call. */
  call: number;
  /** How many of its calls had no answer. */
  failures: number;
  /** It was sent at least once, so the engine may have it. */
  left: boolean;
  /** The person took it away after it had left. */
  takenAway: boolean;
  /** Runs until its next call. */
  pause?: ReturnType<typeof setTimeout>;
}

/**
 * Gets the messages of a person to the engine, one after the other. Each goes under its
 * own id until there is an answer, and the engine knows it again by that id: so it
 * arrives once, however often it was sent.
 */
export function makeSending(
  chats: Pick<Chats, "create" | "send" | "stop">,
  given: {
    /** The conversation is there from now on. */
    made(threadId: string): void;
    /** The engine does not take this message. */
    refused(message: OutgoingMessage, fault: DataFault): void;
  },
): StoreApi<Sending> {
  /** The conversations that have to be made before something is sent to them. */
  const unmade = new Set<string>();
  let turn: Turn | undefined;
  let patience: ReturnType<typeof setTimeout> | undefined;
  let ended = false;

  return createStore<Sending>()((set, get) => {
    /** Shows what is unsent. The time of the first one begins anew where it `isNew`. */
    function show(
      unsent: readonly OutgoingMessage[],
      isNew = unsent[0] !== get().unsent[0],
    ): void {
      if (!isNew) return set({ unsent });
      clearTimeout(patience);
      if (unsent.length > 0)
        patience = setTimeout(() => set({ lost: true }), PATIENCE);
      set({ unsent, lost: false });
    }

    /** Takes messages out. A turn that `isOver` ends with it. */
    function leave(
      goes: (message: OutgoingMessage) => boolean,
      isOver: boolean,
    ): void {
      const before = get().unsent;
      const unsent = before.filter((each) => !goes(each));
      if (!isOver) {
        if (unsent.length < before.length) show(unsent);
        return;
      }
      clearTimeout(turn?.pause);
      turn = undefined;
      show(unsent, true);
    }

    /** Gives the first message its turn, unless another one has it. */
    function next(): void {
      const message = get().unsent.at(0);
      if (ended || turn || !message) return;
      turn = { message, call: 0, failures: 0, left: false, takenAway: false };
      go(turn);
    }

    /** Makes the next call for a message, now. */
    function go(own: Turn): void {
      const { message } = own;
      const { threadId } = message;
      clearTimeout(own.pause);
      if (unmade.has(threadId)) {
        void ask(
          own,
          () => chats.create(threadId),
          () => made(threadId),
        );
        return;
      }
      own.left = true;
      void ask(
        own,
        () => chats.send(message),
        ({ run }) => {
          if (turn !== own) return;
          leave((each) => each === message, true);
          // Once, and nobody is told how it went: for the person the message is gone.
          if (own.takenAway) chats.stop(run.id).catch(() => undefined);
          next();
        },
      );
    }

    /**
     * Runs one call. An answer counts also where a newer call is on its way, a failure
     * only from the newest: what the older one could not do, the newer one still can.
     */
    async function ask<T>(
      own: Turn,
      run: () => Promise<T>,
      answered: (answer: T) => void,
    ): Promise<void> {
      const call = (own.call += 1);
      let answer: T;
      try {
        answer = await run();
      } catch (thrown) {
        if (turn === own && own.call === call) fail(own, thrown);
        return;
      }
      if (!ended) answered(answer);
    }

    /** A conversation is there: the message that waited for it goes. */
    function made(threadId: string): void {
      if (!unmade.delete(threadId)) return;
      given.made(threadId);
      if (turn?.message.threadId === threadId && !turn.left) go(turn);
    }

    /** A call failed: it goes again after a pause, or the engine does not take the message. */
    function fail(own: Turn, thrown: unknown): void {
      if (!(thrown instanceof DataFault) || thrown.kind === "no-answer") {
        const pause = PAUSES.at(own.failures) ?? LONGEST_PAUSE;
        own.failures += 1;
        own.pause = setTimeout(() => go(own), pause);
        return;
      }
      // Without a session no other message would be taken either.
      const back = get().unsent.filter(
        (each) => thrown.kind === "refused" || each === own.message,
      );
      leave((each) => back.includes(each), true);
      for (const each of back) given.refused(each, thrown);
      next();
    }

    return {
      unsent: [],
      lost: false,
      press(message, isFirst) {
        if (ended) return;
        if (isFirst) unmade.add(message.threadId);
        show([...get().unsent, message]);
        next();
      },
      arrived(id) {
        const isTurn = turn?.message.id === id;
        // Only the answer names the work that has to be stopped.
        if (ended || (isTurn && turn?.takenAway)) return;
        leave((each) => each.id === id, isTurn);
        next();
      },
      takeAway(id) {
        if (ended) return;
        const isTurn = turn?.message.id === id;
        if (turn && isTurn && turn.left) turn.takenAway = true;
        leave((each) => each.id === id, isTurn && !turn?.left);
        next();
      },
      retry() {
        if (turn) go(turn);
      },
      end() {
        ended = true;
        clearTimeout(turn?.pause);
        clearTimeout(patience);
        turn = undefined;
      },
    };
  });
}
