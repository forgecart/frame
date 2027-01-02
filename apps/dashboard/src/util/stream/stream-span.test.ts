import assert from "node:assert/strict";
import { test } from "node:test";

import { leadLines } from "./stream-lines.ts";
import { streamSpanOf } from "./stream-span.ts";

/** The edges of a box from `left` to `right`. */
const box = (left: number, right: number) => ({
  left,
  right,
  width: right - left,
});

test("a line stands above a page that follows the conversation, and a box that does not fit gives the whole width", () => {
  const leads = leadLines([
    { kind: "page", id: "1" },
    { kind: "bubble", id: "2" },
    { kind: "bubble", id: "3" },
    { kind: "page", id: "4" },
    { kind: "page", id: "5" },
  ]);
  assert.deepEqual([...leads], ["4"]);

  const feed = box(100, 1100);
  assert.deepEqual(streamSpanOf(feed, box(300, 900)), {
    start: 200,
    width: 600,
  });
  const whole = { start: 0, width: 1000 };
  assert.deepEqual(streamSpanOf(feed, box(98, 900)), whole);
  assert.deepEqual(streamSpanOf(feed, box(300, 1102)), whole);
});
