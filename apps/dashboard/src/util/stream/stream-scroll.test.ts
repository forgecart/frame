import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import {
  ColumnGlide,
  arrivalTarget,
  endGlideFrom,
  footRoom,
  glideVerdict,
  holdVerdict,
  type GlideStep,
} from "./stream-scroll.ts";

/** What a glide needs of the column: it goes to where it is sent at once. */
class MadeUpColumn extends EventTarget {
  scrollTop = 0;
  readonly clientHeight = 800;

  scrollTo({ top }: { top: number }): void {
    this.scrollTop = top;
  }
}

/** Sets the browser's animation frames for one test; what it gives back draws the next frame. */
function animationFrames(t: TestContext): () => void {
  let waiting: FrameRequestCallback | null = null;
  Object.assign(globalThis, {
    requestAnimationFrame(callback: FrameRequestCallback): number {
      waiting = callback;
      return 1;
    },
    cancelAnimationFrame(): void {
      waiting = null;
    },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "requestAnimationFrame");
    Reflect.deleteProperty(globalThis, "cancelAnimationFrame");
  });
  return () => {
    const callback = waiting;
    assert.ok(callback !== null, "nothing waits for the next frame");
    waiting = null;
    callback(0);
  };
}

test("the way to the end of the column is seen from where the reader is while it is not longer than a view", () => {
  assert.equal(endGlideFrom(300, 1100, 800), 300);
  assert.equal(endGlideFrom(1100, 1100, 800), 1100);
});

test("a longer way to the end is cut short to its last stretch, from either side", () => {
  assert.equal(endGlideFrom(0, 4000, 800), 3800);
  assert.equal(endGlideFrom(4000, 0, 800), 200);
});

test("a page lands with the line above it at the top, with its own top when the title would be out of sight, and the first page at the very top", () => {
  const marks = { line: 1000, top: 1049, titleBottom: 1120 };
  assert.equal(arrivalTarget(marks, 600, 5000), 1000);
  assert.equal(arrivalTarget({ ...marks, titleBottom: 1601 }, 600, 5000), 1049);
  assert.equal(arrivalTarget(marks, 600, 900), 900);
  assert.equal(
    arrivalTarget({ line: null, top: 16, titleBottom: 90 }, 600, 5000),
    0,
  );
});

test("the foot is as high as the last page is short, also where all pages together do not fill the column", () => {
  assert.equal(footRoom(1000, 800, 1500), 300);
  assert.equal(footRoom(600, 800, 1500), 0);
  assert.equal(footRoom(0, 800, 300), 0);
  assert.equal(footRoom(500, 936, 924), 512);
});

test("each step of the movement ends in one answer: go on, follow the line, rest, or leave it to the reader", () => {
  const step: GlideStep = {
    previous: 100,
    at: 150,
    to: 1000,
    target: 1000,
    still: 0,
  };
  assert.equal(glideVerdict(step), "moving");
  assert.equal(glideVerdict({ ...step, target: 1002 }), "retarget");
  assert.equal(glideVerdict({ ...step, at: 97 }), "reader");
  assert.equal(glideVerdict({ ...step, at: 999 }), "landed");
  assert.equal(glideVerdict({ ...step, at: 100, still: 4 }), "still");

  assert.equal(holdVerdict(1000, 1000, 1001), "kept");
  assert.equal(holdVerdict(1000, 1000, 2000), "reseat");
  assert.equal(holdVerdict(400, 1000, 1000), "taken");
});

test("a landing holds its line until the reader takes the column", (t) => {
  const nextFrame = animationFrames(t);
  const column = new MadeUpColumn();
  let line = 1000;
  let released = 0;
  const glide = new ColumnGlide(() => {
    released += 1;
  });

  glide.land(column as unknown as HTMLElement, () => line, "smooth");
  nextFrame();
  nextFrame();
  assert.equal(column.scrollTop, 1000);
  assert.equal(released, 1);

  line = 2000;
  assert.equal(glide.reseat(), true);
  assert.equal(column.scrollTop, 2000);

  column.dispatchEvent(new Event("wheel"));
  line = 3000;
  assert.equal(glide.busy(), false);
  assert.equal(glide.reseat(), false);
  assert.equal(column.scrollTop, 2000);
  assert.equal(released, 1);
});
