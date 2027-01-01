import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import {
  visibilityGatedTicks,
  type PageInSight,
} from "./visibility-poll.util.ts";

const POLL_MS = 15_000;

/** A page that asks again and again, in a tab and on a clock that the test moves. */
function pageOf(
  t: TestContext,
  { hidden = false, near }: { hidden?: boolean; near?: boolean } = {},
) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const listeners = new Set<() => void>();
  const tab = {
    hidden,
    addEventListener: (_type, run) => void listeners.add(run),
    removeEventListener: (_type, run) => void listeners.delete(run),
  } satisfies PageInSight;
  let calls = 0;
  const ticks = visibilityGatedTicks(POLL_MS, () => (calls += 1), {
    near,
    page: tab,
  });
  return {
    ...ticks,
    calls: () => calls,
    listeners: () => listeners.size,
    /** The browser says `visibilitychange`. */
    sign(isHidden: boolean) {
      tab.hidden = isHidden;
      for (const run of listeners) run();
    },
    wait: (ms: number) => t.mock.timers.tick(ms),
  };
}

test("ODPG-0022 while the tab is in the background nothing is asked", (t) => {
  const page = pageOf(t, { hidden: true });
  page.wait(0);
  page.wait(3 * POLL_MS);
  assert.equal(page.calls(), 0);
});

test("ODPG-0023 a sign of the browser that changes nothing does not begin the time anew", (t) => {
  const page = pageOf(t);
  page.wait(0);
  assert.equal(page.calls(), 1);

  page.wait(POLL_MS / 2);
  page.sign(false);
  page.watch(true);
  page.wait(0);
  assert.equal(page.calls(), 1);

  page.wait(POLL_MS / 2 - 1);
  assert.equal(page.calls(), 1);
  page.wait(1);
  assert.equal(page.calls(), 2);
});

test("ODPG-0024 a page in front asks at once, then after each fixed time, and stops when it ends", (t) => {
  const page = pageOf(t);
  page.wait(0);
  assert.equal(page.calls(), 1);
  page.wait(POLL_MS - 1);
  assert.equal(page.calls(), 1);
  page.wait(1);
  assert.equal(page.calls(), 2);
  page.wait(POLL_MS);
  assert.equal(page.calls(), 3);

  page.end();
  page.wait(2 * POLL_MS);
  assert.equal(page.calls(), 3);
});

test("ODPG-0025 whoever comes back to the tab gets an answer at once, and the fixed time begins there", (t) => {
  const page = pageOf(t);
  page.wait(0);
  assert.equal(page.calls(), 1);

  page.wait(POLL_MS / 2);
  page.sign(true);
  page.wait(2 * POLL_MS);
  assert.equal(page.calls(), 1);

  page.sign(false);
  page.wait(0);
  assert.equal(page.calls(), 2);
  page.wait(POLL_MS - 1);
  assert.equal(page.calls(), 2);
  page.wait(1);
  assert.equal(page.calls(), 3);
});

test("ODPG-0026 asking now asks once and leaves the next time as it was, and asks nothing in the background", (t) => {
  const page = pageOf(t);
  page.wait(0);
  assert.equal(page.calls(), 1);

  page.wait(POLL_MS / 2);
  page.askNow();
  assert.equal(page.calls(), 2);
  page.wait(POLL_MS / 2 - 1);
  assert.equal(page.calls(), 2);
  page.wait(1);
  assert.equal(page.calls(), 3);

  page.sign(true);
  page.askNow();
  page.wait(0);
  assert.equal(page.calls(), 3);

  page.sign(false);
  page.wait(0);
  assert.equal(page.calls(), 4);
  page.wait(POLL_MS - 1);
  assert.equal(page.calls(), 4);
});

test("ODPG-0027 a page far from view asks nothing, near again it asks at once, and after its end nothing is left", (t) => {
  const page = pageOf(t, { near: false });
  page.wait(0);
  page.askNow();
  page.wait(3 * POLL_MS);
  assert.equal(page.calls(), 0);

  page.watch(true);
  page.wait(0);
  assert.equal(page.calls(), 1);
  assert.equal(page.listeners(), 1);

  page.end();
  assert.equal(page.listeners(), 0);
  page.watch(false);
  page.watch(true);
  page.askNow();
  page.wait(0);
  page.wait(2 * POLL_MS);
  assert.equal(page.calls(), 1);
});
