import assert from "node:assert/strict";
import { test } from "node:test";

import { atEnd, heldTop, keepVerdict, roomFor } from "./stream-keep.ts";

test("the end counts within 8 px and never in the foot, and the column lends the room that a place needs", () => {
  assert.equal(atEnd(992, 1000, 0), true);
  assert.equal(atEnd(991, 1000, 0), false);
  assert.equal(atEnd(1000, 1000, 12), false);

  assert.equal(roomFor(56, 1149, 1133), 40);
  assert.equal(roomFor(10, 1149, 1133), 0);
  // The pages do not fill the view: the room fills it first.
  assert.equal(roomFor(20, 1039, 1133), 114);

  assert.equal(heldTop(500, 300, 200), 600);
  assert.equal(heldTop(10, 0, 49), 0);
});

test("a scroll of the reader counts more than their place from before", () => {
  const facts = {
    at: 0,
    range: 3522,
    target: 3522,
    seat: 3521,
    seen: 3521,
    foot: 0,
    scrolled: true,
  };
  assert.equal(keepVerdict(facts), "taken");
  // Without a scroll, or where the keeper left the column, the browser moved it.
  assert.equal(keepVerdict({ ...facts, scrolled: false }), "hold");
  assert.equal(keepVerdict({ ...facts, at: 3521 }), "hold");
  // The reader scrolled to the end, which has moved on since.
  const toEnd = { ...facts, at: 3521, seat: 1000, target: 1000, range: 3600 };
  assert.equal(keepVerdict(toEnd), "end");
});
