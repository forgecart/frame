import assert from "node:assert/strict";
import { test } from "node:test";

import { mostInView, nearAfter, type TurnBox } from "./stream-watch.ts";

/** A box that stands from `top` to `bottom`. */
const box = (top: number, bottom: number) =>
  ({ getBoundingClientRect: () => ({ top, bottom }) }) as unknown as Element;

const page = (id: string, top: number, bottom: number): TurnBox => ({
  id,
  box: box(top, bottom),
});

test("the page with the most of itself in view is the one in view, and with two alike it stays the one it was", () => {
  const column = box(0, 800);
  assert.equal(
    mostInView(
      column,
      [page("first", -500, 300), page("second", 300, 900)],
      "first",
    ),
    "second",
  );

  const alike = [page("first", -500, 400), page("second", 400, 900)];
  assert.equal(mostInView(column, alike, "first"), "first");
  assert.equal(mostInView(column, alike, "second"), "second");

  assert.equal(mostInView(column, [page("first", -900, -10)], "first"), null);
});

test("a report that changes nothing leaves the set of the near pages as it is", () => {
  const near: ReadonlySet<string> = new Set(["first", "second"]);
  const same = new Map([
    ["first", true],
    ["third", false],
  ]);
  assert.equal(nearAfter(near, same), near);

  const after = nearAfter(
    near,
    new Map([
      ["first", false],
      ["third", true],
    ]),
  );
  assert.notEqual(after, near);
  assert.deepEqual(after, new Set(["second", "third"]));
});
