/** What is read of `document`, so that a test can hand in its own. */
export interface PageInSight {
  readonly hidden: boolean;
  addEventListener(type: "visibilitychange", run: () => void): void;
  removeEventListener(type: "visibilitychange", run: () => void): void;
}

/**
 * The house poll metronome — ONE copy for every surface that asks again and
 * again. It calls `tick` every `pollMs`, GATED on two things: the tab is in
 * front, and the page is near the view. A closed gate has no timer at all
 * (nothing polls behind a background tab), and a gate that opens calls at once,
 * so whoever comes back sees a fresh answer.
 *
 * - `askNow` is the manual retry: one call at once, and the next one comes when
 *   it would have come anyway. Behind a closed gate it does nothing, because the
 *   way back asks by itself.
 * - `watch` says whether the page is near the view: in the column a page is one
 *   of several, and only the ones in or near the view are being watched. A
 *   surface that is alone on screen leaves it out.
 * - `end` leaves no timer and no listener behind.
 */
export function visibilityGatedTicks(
  pollMs: number,
  tick: () => void,
  options: {
    /** Whether the page is near the view at the start; true where it is left out. */
    near?: boolean;
    /** `document` where it is left out. */
    page?: PageInSight;
  } = {},
): { askNow(): void; watch(near: boolean): void; end(): void } {
  const { page = document } = options;
  let { near = true } = options;
  let open = false;
  let ended = false;
  let first: ReturnType<typeof setTimeout> | undefined;
  let next: ReturnType<typeof setInterval> | undefined;

  /** Opens or closes the gate. What changes nothing at it never restarts the cadence. */
  function follow(): void {
    const opens = !ended && near && !page.hidden;
    if (opens === open) return;
    open = opens;
    clearTimeout(first);
    clearInterval(next);
    if (!open) return;
    first = setTimeout(() => {
      // Before the call, which may end it all.
      next = setInterval(tick, pollMs);
      tick();
    }, 0);
  }

  page.addEventListener("visibilitychange", follow);
  follow();

  return {
    askNow() {
      if (open) tick();
    },
    watch(isNear) {
      near = isNear;
      follow();
    },
    end() {
      ended = true;
      page.removeEventListener("visibilitychange", follow);
      follow();
    },
  };
}
