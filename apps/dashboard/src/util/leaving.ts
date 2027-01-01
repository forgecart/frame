"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefCallback,
} from "react";
import { createStore, useStore } from "zustand";

/** The element's own movements that come to an end; what stands in it is not asked. */
function movementsOf(element: HTMLElement): Animation[] {
  return element
    .getAnimations()
    .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity);
}

/**
 * Lets a part go with its last movement: it is drawn until that has ended, and
 * neither a press nor a key reaches it meanwhile. `now` is what the part shows,
 * or null when it is to go.
 *
 * The movement and its time stand in the style sheet alone, under the class that
 * the caller gives the element while it goes. Where the style sheet sets none, as
 * for a person who asks for less movement, the part is gone at once.
 *
 * @example
 * const { shown, isLeaving, leavingRef } = useLeaving(words);
 * if (shown === null) return null;
 * return <p ref={leavingRef} className={isLeaving ? "fc-chat-piece-out" : ""}>{shown}</p>;
 */
export function useLeaving<T>(now: T | null): {
  /** What is drawn: `now`, and while it goes the last thing that it was. */
  readonly shown: T | null;
  /** It is on its way out: the caller gives its element the class that goes. */
  readonly isLeaving: boolean;
  /** For the element with that class. */
  readonly leavingRef: RefCallback<HTMLElement>;
} {
  const [isGone, setIsGone] = useState(now === null);
  if (isGone && now !== null) setIsGone(false);
  const isLeaving = now === null && !isGone;

  // Asked only while the part goes: `now` can be a new object at each drawing, and
  // to draw again for each of them would never come to an end.
  const [kept] = useState(() =>
    createStore<{ last: T | null }>(() => ({ last: now })),
  );
  const last = useStore(kept, (state) => (isLeaving ? state.last : null));
  useLayoutEffect(() => {
    if (now !== null) kept.setState({ last: now });
  }, [kept, now]);

  const drawn = useRef<HTMLElement>(null);
  const leavingRef = useCallback((element: HTMLElement | null) => {
    drawn.current = element;
  }, []);

  // Before the browser paints, or a part without a movement would be seen once more.
  useLayoutEffect(() => {
    if (!isLeaving) return;
    const element = drawn.current;
    const movements = element === null ? [] : movementsOf(element);
    if (element === null || movements.length === 0) {
      setIsGone(true);
      return;
    }
    let isAwaited = true;
    element.inert = true;
    // One that is broken off counts as ended.
    void Promise.allSettled(movements.map(({ finished }) => finished)).then(
      () => {
        if (isAwaited) setIsGone(true);
      },
    );
    return () => {
      isAwaited = false;
      element.inert = false;
    };
  }, [isLeaving]);

  return { shown: isLeaving ? last : now, isLeaving, leavingRef };
}
