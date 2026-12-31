"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";

import type { AsyncState } from "../type/home.types.ts";
import { type LoadingPhase, useLoadingPhase } from "./loading-policy.util.ts";
import { loadingState } from "./subscription-async.util.ts";

/**
 * A page's FIRST read, as the page draws it: the read's truthful state, the
 * phase the loading policy makes of it, and the one way to run it again.
 */
export interface PageLoad<T> {
  /** The read's own lifecycle — loading, success with its data, or error. */
  readonly state: AsyncState<T>;
  /** What the page draws for it: nothing for 150 ms, then a skeleton held 300 ms. */
  readonly phase: LoadingPhase;
  /** The skeleton is up: draw it, and the header's own loading face. */
  readonly skeleton: boolean;
  /** The read failed: draw `ErrorState` with `reload` as its retry. */
  readonly failed: boolean;
  /** The read landed: draw the page. */
  readonly ready: boolean;
  /** Run the read again — the error state's "Try again". */
  reload(): void;
}

/**
 * Wraps the read a page makes into the loading language's lifecycle. `read` is
 * called once when the page is there and once per `reload`; one that is still in
 * flight when the next starts, or when the page goes, is dropped, and its signal
 * says so.
 *
 * With `first`, what the server sent with the page, the page is drawn at once,
 * there and in the browser, and nothing is read again before a `reload`.
 *
 * @example
 * const load = usePageLoad((signal) => products.read(signal));
 * if (load.failed) return <ErrorState variant="card" title="Couldn't load your products" onRetry={load.reload} />;
 * if (load.skeleton) return <Skeleton repeat={3} />;
 * if (load.ready) return …the page…;
 */
export function usePageLoad<T>(
  read: (signal: AbortSignal) => Promise<T>,
  first?: T,
): PageLoad<T> {
  const sent = first !== undefined;
  const [state, setState] = useState<AsyncState<T>>(
    sent
      ? { status: "success", data: first, refreshing: false }
      : loadingState<T>(),
  );
  /** How many times the page asked for the read again. */
  const [again, setAgain] = useState(0);
  const isSent = again === 0 && sent;

  const start = useEffectEvent(async (signal: AbortSignal) => read(signal));
  useEffect(() => {
    if (isSent) return;
    const given = new AbortController();
    const settle = (settled: AsyncState<T>) => {
      if (!given.signal.aborted) setState(settled);
    };
    start(given.signal).then(
      (data) => settle({ status: "success", data, refreshing: false }),
      () => settle({ status: "error", data: null, refreshing: false }),
    );
    return () => given.abort();
  }, [again, isSent]);

  const phase = useLoadingPhase(state);
  return {
    state,
    phase,
    skeleton: phase === "skeleton",
    failed: phase === "error",
    ready: phase === "content" || phase === "refreshing",
    reload: useCallback(() => {
      setState(loadingState<T>());
      setAgain((count) => count + 1);
    }, []),
  };
}
