import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import {
  publishState,
  type DeploymentTold,
  type Preparation,
  type PublishCalls,
  type PublishState,
} from "./publish.ts";

/** After this time a preparation that still runs counts as not there, so that it locks nothing for ever. */
const PREPARATION_LIMIT_MS = 180_000;

interface PublishKnown {
  /** How the last publish stands; null until the engine has told something once. */
  readonly state: PublishState | null;
  /** No publish can be started now: one is on its way, or nothing is known yet. */
  readonly locked: boolean;
}

/** What is known before the engine has told anything. */
export const NOTHING_KNOWN: PublishKnown = { state: null, locked: true };

/** How long to wait before the connection is opened again, after it has ended `count` times. */
function pauseAfter(count: number): number {
  return Math.min(1_000 * 2 ** (count - 1), 15_000);
}

/**
 * How the last publish of the shop stands, for one page and never for more. All
 * parts of the page share one connection, which is open while one of them listens.
 * One that ends is opened again after a while, and what is known stays.
 */
export function createPublishStore(calls: PublishCalls | null) {
  const store: StoreApi<PublishKnown> = createStore<PublishKnown>()(
    () => NOTHING_KNOWN,
  );
  /** What was told last; undefined until something was. */
  let told: DeploymentTold | null | undefined;
  /** The preparation that was heard of last while it ran, by its time, and when that was. */
  let heard: { readonly preparedAt: number; readonly at: number } | undefined;
  let callers = 0;
  let connection: AbortController | undefined;
  /** The session was refused. It never comes back, so nothing is asked from then on. */
  let sessionOver = false;
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let limitTimer: ReturnType<typeof setTimeout> | undefined;

  /** For how long a preparation that runs still counts. */
  function timeLeft(preparation: Preparation): number {
    const preparedAt = preparation.preparedAt.getTime();
    if (heard?.preparedAt !== preparedAt)
      heard = { preparedAt, at: Date.now() };
    return heard.at + PREPARATION_LIMIT_MS - Date.now();
  }

  /** Brings what was told last into the store, and again once its preparation runs too long. */
  function show(): void {
    clearTimeout(limitTimer);
    if (told === undefined) return;
    let counted = told;
    if (told?.preparation?.state === "running") {
      const left = timeLeft(told.preparation);
      if (left > 0) limitTimer = setTimeout(show, left);
      else counted = { ...told, preparation: null };
    }
    const state = publishState(counted);
    store.setState({
      state,
      locked: state.step !== "idle" && state.step !== "failed",
    });
  }

  /** Takes over what was told, unless something later is known already. */
  function take(next: DeploymentTold | null): void {
    if (told && (next === null || next.updatedAt < told.updatedAt)) return;
    told = next;
    show();
  }

  /** Listens until `signal` ends, for the `count`th time. */
  async function follow(
    from: PublishCalls,
    signal: AbortSignal,
    count: number,
  ): Promise<void> {
    try {
      await from.watchDeployment((next) => {
        if (!signal.aborted) take(next);
      }, signal);
    } catch (fault) {
      // Any other fault can be over a moment later.
      if (fault instanceof DataFault && fault.kind === "refused")
        sessionOver = true;
    }
    if (signal.aborted || sessionOver) return;
    reopenTimer = setTimeout(
      () => void follow(from, signal, count + 1),
      pauseAfter(count),
    );
  }

  return {
    store,

    /** Opens the connection, unless it is open, and gives back what ends it for this caller. */
    connect(mayRead: boolean): () => void {
      if (calls === null || !mayRead) return () => {};
      let listens = true;
      callers += 1;
      if (callers === 1) {
        // A preparation that is known already may have run too long in the meantime.
        show();
        connection = new AbortController();
        if (!sessionOver) void follow(calls, connection.signal, 1);
      }
      return () => {
        if (!listens) return;
        listens = false;
        callers -= 1;
        if (callers > 0) return;
        connection?.abort();
        clearTimeout(reopenTimer);
        clearTimeout(limitTimer);
      };
    },
  };
}
export type PublishStore = ReturnType<typeof createPublishStore>;
