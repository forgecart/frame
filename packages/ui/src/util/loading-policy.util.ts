"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { createStore, useStore } from "zustand";

import type { AsyncState } from "../type/home.types.ts";

/**
 * THE timing policy, in one place.
 *
 * The numbers are literal types on purpose: a policy whose fields were `number`
 * would let one page tune itself, which is how a dashboard ends up with seven
 * debounce constants. A read that finishes inside `showDelayMs` shows nothing at
 * all; one that crosses it shows its skeleton for at least `minVisibleMs`, so a
 * placeholder never strobes; and a refresh that still holds data keeps it.
 */
export const LOADING_TIMING = {
  showDelayMs: 150,
  minVisibleMs: 300,
  keepStaleOnRefresh: true,
} as const;

/**
 * What a widget DRAWS, as opposed to what its read is doing.
 *
 * - `pending`    — loading, but too early to say so: draw the last frame.
 * - `skeleton`   — a first load that crossed the show delay.
 * - `content`    — data, settled.
 * - `refreshing` — data, revalidating: keep it, dim it, veil it.
 * - `error`      — the read failed.
 */
export type LoadingPhase =
  "pending" | "skeleton" | "content" | "refreshing" | "error";

/** What the two timers of a policy have settled. */
interface LoadingTimers {
  /** The show delay elapsed while the first load was still running. */
  readonly shown: boolean;
  /** The minimum-visible window of a shown skeleton is still open. */
  readonly held: boolean;
}

/** A FIRST load — the only lifecycle that may ever reach a skeleton. */
function isFirstLoad<T>(state: AsyncState<T>): boolean {
  return (
    state.status === "loading" &&
    state.data == null &&
    state.refreshing !== true
  );
}

/**
 * The two timers behind the phase of one read. `follow` hears of each state of
 * the read; `stop` cancels what still runs when the widget goes away.
 *
 * - A first load is `pending` until `showDelayMs`, then `skeleton`, held for at
 *   least `minVisibleMs` from the moment it became visible.
 * - A revalidation (`refreshing`, or `loading` that still holds data) is
 *   `refreshing` and NEVER a skeleton — keep-stale is the whole point.
 * - An error is `error` immediately, because a failure is never delayed.
 * - A success is `content`, but not before a shown skeleton's minimum has elapsed.
 */
export function createLoadingPhase() {
  const timers = createStore<LoadingTimers>(() => ({
    shown: false,
    held: false,
  }));
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let minTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelShow(): void {
    clearTimeout(showTimer);
    showTimer = undefined;
  }

  return {
    timers,
    follow<T>(state: AsyncState<T>): void {
      if (isFirstLoad(state)) {
        if (showTimer !== undefined || timers.getState().shown) return;
        showTimer = setTimeout(() => {
          showTimer = undefined;
          timers.setState({ shown: true, held: true });
          minTimer = setTimeout(
            () => timers.setState({ held: false }),
            LOADING_TIMING.minVisibleMs,
          );
        }, LOADING_TIMING.showDelayMs);
        return;
      }
      // The first load ended: a delay that never fired must never flash, and
      // a skeleton that DID show stays up on `held` until its minimum is out.
      cancelShow();
      if (timers.getState().shown) timers.setState({ shown: false });
    },
    stop(): void {
      cancelShow();
      clearTimeout(minTimer);
    },
  };
}

/** The phase a widget should DRAW for the state of its read. */
export function phaseOf<T>(
  state: AsyncState<T>,
  { shown, held }: LoadingTimers,
): LoadingPhase {
  if (state.status === "error") return "error";
  if (state.refreshing === true) return "refreshing";
  if (state.status === "loading") {
    if (state.data != null) return "refreshing";
    return shown ? "skeleton" : "pending";
  }
  return held ? "skeleton" : "content";
}

/** Polices the state of a read into the phase its widget should draw. It never touches the data. */
export function useLoadingPhase<T>(state: AsyncState<T>): LoadingPhase {
  const [policy] = useState(createLoadingPhase);
  // Before the drawing, or the delay could still run out between an answer and what it draws.
  useLayoutEffect(() => policy.follow(state), [policy, state]);
  useEffect(() => policy.stop, [policy]);
  return phaseOf(state, useStore(policy.timers));
}
