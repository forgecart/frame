"use client";

import { useEffect, useState } from "react";

/** Two frames this near each other had no stop between them. */
const ON_TIME_MS = 50;
/** So many of them in a row, and the browser keeps up again. */
const CALM_FRAMES = 2;
/** A machine that never keeps up is not waited for any longer. */
const AT_MOST_MS = 500;

/**
 * `wanted`, once the browser keeps up. A site that is opened or closed keeps it busy for a
 * moment, and a movement begun in that moment is over before its second frame is drawn.
 *
 * `begins` is what it says until then: `false`, so that what is wanted from the start comes in its
 * movement too; or `null` for what stands from the start as it is wanted, and moves only later.
 */
export function useOnceCalm(
  wanted: boolean,
  begins: boolean | null = false,
): boolean {
  const [given, setGiven] = useState(begins ?? wanted);
  useEffect(() => {
    if (given === wanted) return;
    const begun = performance.now();
    let last = Number.NEGATIVE_INFINITY;
    let onTime = 0;
    let frame = 0;
    const look = (now: number): void => {
      onTime = now - last < ON_TIME_MS ? onTime + 1 : 0;
      last = now;
      if (onTime < CALM_FRAMES && now - begun < AT_MOST_MS) {
        frame = requestAnimationFrame(look);
        return;
      }
      setGiven(wanted);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [given, wanted]);
  return given;
}
