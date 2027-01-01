import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import {
  publishState,
  siteOf,
  type DeploymentTold,
  type LastPublish,
  type Preparation,
  type PublishCalls,
  type PublishState,
} from "./publish.ts";

/** After this time a preparation that still runs counts as not there, so that it locks nothing for ever. */
const PREPARATION_LIMIT_MS = 180_000;

/**
 * For how long after a lost answer the next press asks for the same publish. Every
 * call ends much sooner, so the first try can start nothing any more after it.
 */
const ASK_AGAIN_MS = 60_000;

/** Somebody else pressed first. */
const ANOTHER_RUNS = "deployment.publication_running";

interface PublishKnown {
  /** How the last publish stands; null until the engine has told something once. */
  readonly state: PublishState | null;
  /** No publish can be started now: one is on its way, or nothing is known yet. */
  readonly locked: boolean;
  /** Why the last press of this window came to nothing; null when it did not, or when the publish itself says why. */
  readonly refusal: DataFault | null;
}

/** What is known before the engine has told anything. */
export const NOTHING_KNOWN: PublishKnown = {
  state: null,
  locked: true,
  refusal: null,
};

/** One publish that this window asks for. */
interface Attempt {
  readonly id: string;
  readonly versionId: string;
  /** When its answer got lost; undefined while none has. */
  lostAt?: number;
  /** The engine has told of it. */
  began: boolean;
}

function noAnswer(): DataFault {
  return new DataFault({ code: "unavailable", kind: "no-answer" });
}

/** The fault of a call. Anything but a `DataFault` means that no answer came through. */
function faultOf(reason: unknown): DataFault {
  return reason instanceof DataFault ? reason : noAnswer();
}

/** Nothing more will come of this preparation: a version, a failure, or files that were left out. */
function isOver(preparation: Preparation): boolean {
  return (
    preparation.state === "failed" ||
    (preparation.state === "ready" &&
      (preparation.withheldCount > 0 || preparation.versionId !== null))
  );
}

/** What was told of the last publish is at least as new as this answer. */
function overtakes(last: LastPublish | null, answer: LastPublish): boolean {
  return (
    last !== null &&
    (last.id === answer.id || last.startedAt > answer.startedAt)
  );
}

/** How long to wait before the connection is opened again, after it has ended `count` times. */
function pauseAfter(count: number): number {
  return Math.min(1_000 * 2 ** (count - 1), 15_000);
}

/**
 * How the last publish of the shop stands, for one page and never for more. All
 * parts of the page share one connection, which is open while one of them listens.
 * One that ends is opened again after a while, and what is known stays. `newId`
 * makes the id of a publish.
 */
export function createPublishStore(
  calls: PublishCalls | null,
  newId: () => string,
) {
  const store: StoreApi<PublishKnown> = createStore<PublishKnown>()(
    () => NOTHING_KNOWN,
  );
  /** What was told last; undefined until something was. */
  let told: DeploymentTold | null | undefined;
  /** What the engine answered to the last press. It stands in for the last publish until that is told. */
  let answered: LastPublish | undefined;
  /** The preparation that was heard of last, by its time, and when it was first. */
  let heard: { readonly preparedAt: number; readonly at: number } | undefined;
  /** A press is on its way. */
  let pressed = false;
  /** Gets each preparation that is told, while a press waits for its own. */
  let awaiting: ((told: Preparation | null) => void) | undefined;
  /** What this window asked for last. */
  let attempt: Attempt | undefined;
  let refusal: DataFault | null = null;
  /** The id of the last publish that was known when the refusal came. */
  let lastAtRefusal: string | undefined;
  let callers = 0;
  let connection: AbortController | undefined;
  /** The session was refused. It never comes back, so nothing is asked from then on. */
  let sessionOver = false;
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let limitTimer: ReturnType<typeof setTimeout> | undefined;

  /** For how long this preparation still counts. */
  function timeLeft(preparation: Preparation): number {
    const at =
      heard?.preparedAt === preparation.preparedAt.getTime()
        ? heard.at
        : Date.now();
    return at + PREPARATION_LIMIT_MS - Date.now();
  }

  function lastPublish(): LastPublish | null {
    return answered ?? told?.last ?? null;
  }

  /** Brings what is known into the store, and again once the preparation runs too long. */
  function show(): void {
    clearTimeout(limitTimer);
    if (told === undefined) return;
    let counted = told && { ...told, last: lastPublish() };
    if (counted?.preparation?.state === "running") {
      const left = timeLeft(counted.preparation);
      if (left > 0) limitTimer = setTimeout(show, left);
      else counted = { ...counted, preparation: null };
    }
    let state = publishState(counted);
    const runs = state.step !== "idle" && state.step !== "failed";
    // Nobody sees how the publish before ended, nor a gap between two steps.
    if (pressed && !runs)
      state = { step: "preparing", ...(counted && siteOf(counted)) };
    store.setState({ state, locked: pressed || runs, refusal });
  }

  /** Takes over what was told, unless something later is known already. */
  function take(next: DeploymentTold | null): void {
    if (attempt && next?.last?.id === attempt.id) attempt.began = true;
    if (told && (next === null || next.updatedAt < told.updatedAt)) return;
    told = next;
    const preparedAt = next?.preparation?.preparedAt.getTime();
    if (preparedAt !== undefined && preparedAt !== heard?.preparedAt)
      heard = { preparedAt, at: Date.now() };
    if (answered && overtakes(next?.last ?? null, answered))
      answered = undefined;
    const last = lastPublish();
    if (last !== null && last.id !== lastAtRefusal) refusal = null;
    show();
    awaiting?.(next?.preparation ?? null);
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

  /** Opens the connection, unless it is open, and gives back what ends it for this caller. */
  function connect(mayRead: boolean): () => void {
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
  }

  /** Waits until this preparation is told to be over, and for no other. */
  function whenOver(own: Preparation): Promise<Preparation> {
    return new Promise((over, fail) => {
      const limit = setTimeout(() => {
        awaiting = undefined;
        fail(noAnswer());
      }, timeLeft(own));
      awaiting = (next) => {
        if (next?.preparedAt.getTime() !== own.preparedAt.getTime()) return;
        if (!isOver(next)) return;
        clearTimeout(limit);
        awaiting = undefined;
        over(next);
      };
      // The answer may say it already, or what was told before it came.
      awaiting(own);
      awaiting?.(told?.preparation ?? null);
    });
  }

  /** Saves the project and gives back the version to publish; null when the preparation itself stops the publish. */
  async function prepare(from: PublishCalls): Promise<string | null> {
    const answer = await from.prepare();
    take(answer);
    if (answer.preparation === null) throw noAnswer();
    const own = await whenOver(answer.preparation);
    return own.state === "ready" && own.withheldCount === 0
      ? own.versionId
      : null;
  }

  /** One publish from its preparation to its first telling. Throws what stops it. */
  async function start(from: PublishCalls): Promise<void> {
    let own = attempt;
    if (
      own?.lostAt === undefined ||
      own.began ||
      Date.now() - own.lostAt > ASK_AGAIN_MS
    ) {
      const id = newId();
      const versionId = await prepare(from);
      if (versionId === null) return;
      own = { id, versionId, began: false };
      attempt = own;
    }
    own.lostAt = undefined;
    try {
      const answer = await from.publish(own.id, own.versionId);
      answered = overtakes(told?.last ?? null, answer) ? undefined : answer;
    } catch (reason) {
      const fault = faultOf(reason);
      if (fault.kind !== "no-answer") throw fault;
      own.lostAt = Date.now();
      try {
        take(await from.readDeployment());
      } catch {
        // Then only the connection can have told that it began.
      }
      if (!own.began) throw fault;
    }
  }

  /** What is told of a fault that stopped a press. When another publish runs, that one is shown instead. */
  async function refusalOf(
    from: PublishCalls,
    fault: DataFault,
  ): Promise<DataFault | null> {
    if (fault.code !== ANOTHER_RUNS) return fault;
    try {
      take(await from.readDeployment());
      return null;
    } catch (reason) {
      return faultOf(reason);
    }
  }

  return {
    store,
    connect,

    /** Saves the project and publishes what was saved, unless that is locked. Ends when the press is over, and never throws. */
    async press(): Promise<void> {
      if (calls === null || store.getState().locked) return;
      pressed = true;
      refusal = null;
      show();
      // The connection stays until the press is over, also when whoever pressed is gone.
      const disconnect = connect(true);
      let stopped: DataFault | null = null;
      try {
        await start(calls);
      } catch (reason) {
        stopped = await refusalOf(calls, faultOf(reason));
      }
      pressed = false;
      refusal = stopped;
      lastAtRefusal = lastPublish()?.id;
      show();
      disconnect();
    },
  };
}
export type PublishStore = ReturnType<typeof createPublishStore>;
