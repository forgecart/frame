import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { AsyncState } from "../type/home.types.ts";
import {
  createLoadingPhase,
  LOADING_TIMING,
  phaseOf,
} from "./loading-policy.util.ts";

const LOADING: AsyncState<string> = { status: "loading", data: null };
const SUCCESS: AsyncState<string> = { status: "success", data: "value" };
const ERROR: AsyncState<string> = { status: "error", data: null };

/** A widget whose read is in the state `first`, on a clock that the test moves. */
function widgetOf(t: TestContext, first: AsyncState<string>) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const policy = createLoadingPhase();
  let state = first;
  policy.follow(state);
  return {
    phase: () => phaseOf(state, policy.timers.getState()),
    settle(next: AsyncState<string>) {
      state = next;
      policy.follow(state);
    },
    wait: (ms: number) => t.mock.timers.tick(ms),
    stop: policy.stop,
  };
}

test("DFND-0046 the numbers 150 and 300 stand in one place, and old content stays while it is read anew", () => {
  assert.deepEqual(LOADING_TIMING, {
    showDelayMs: 150,
    minVisibleMs: 300,
    keepStaleOnRefresh: true,
  });
});

test("DFND-0042 at 149 ms nothing is shown, at 150 ms the grey shape", (t) => {
  const widget = widgetOf(t, LOADING);
  assert.equal(widget.phase(), "pending");
  widget.wait(149);
  assert.equal(widget.phase(), "pending");
  widget.wait(1);
  assert.equal(widget.phase(), "skeleton");
});

test("DFND-0040 a read of 220 ms shows the grey shape at 150 ms, still at 300 ms, and the content at 450 ms", (t) => {
  const widget = widgetOf(t, LOADING);
  widget.wait(150);
  assert.equal(widget.phase(), "skeleton");
  widget.wait(70);
  widget.settle(SUCCESS);
  assert.equal(widget.phase(), "skeleton");
  widget.wait(80);
  assert.equal(widget.phase(), "skeleton");
  widget.wait(149);
  assert.equal(widget.phase(), "skeleton");
  widget.wait(1);
  assert.equal(widget.phase(), "content");
});

test("DFND-0044 a read of 80 ms never shows the grey shape, also not afterwards", (t) => {
  const widget = widgetOf(t, LOADING);
  widget.wait(80);
  assert.equal(widget.phase(), "pending");
  widget.settle(SUCCESS);
  assert.equal(widget.phase(), "content");
  widget.wait(1000);
  assert.equal(widget.phase(), "content");
});

test("DFND-0043 while old content is read anew it stays, and no grey shape comes", (t) => {
  const widget = widgetOf(t, {
    status: "loading",
    data: "stale",
    refreshing: true,
  });
  assert.equal(widget.phase(), "refreshing");
  widget.wait(1000);
  assert.equal(widget.phase(), "refreshing");
  widget.settle({ status: "success", data: "stale", refreshing: true });
  assert.equal(widget.phase(), "refreshing");
  widget.settle({ status: "loading", data: "stale" });
  widget.wait(1000);
  assert.equal(widget.phase(), "refreshing");
  widget.settle(SUCCESS);
  assert.equal(widget.phase(), "content");
});

test("DFND-0041 a failure is shown at once, also while the grey shape still has time", (t) => {
  const widget = widgetOf(t, LOADING);
  widget.settle(ERROR);
  assert.equal(widget.phase(), "error");

  widget.settle(LOADING);
  widget.wait(150);
  assert.equal(widget.phase(), "skeleton");
  widget.settle(ERROR);
  assert.equal(widget.phase(), "error");
});

test("DFND-0045 a part that has gone has no timer left and changes no more", (t) => {
  const early = widgetOf(t, LOADING);
  early.stop();
  early.wait(1000);
  assert.equal(early.phase(), "pending");
  t.mock.timers.reset();

  const late = widgetOf(t, LOADING);
  late.wait(150);
  late.settle(SUCCESS);
  late.stop();
  late.wait(1000);
  assert.equal(late.phase(), "skeleton");
});
