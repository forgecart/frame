import assert from "node:assert/strict";
import { test } from "node:test";

import { ReaderAtEnd } from "./reader-at-end.util.ts";

const VIEW = 400;
const SLACK = 32;

/** A box of `length` px whose first visible line is at `top`. */
const box = (top: number, length: number) => ({
  scrollTop: top,
  scrollHeight: length,
  clientHeight: VIEW,
});

/** A reader who is at the end of a box of 1000 px. */
function readerAtEnd(): ReaderAtEnd {
  const reader = new ReaderAtEnd(SLACK);
  reader.scrolled(box(600, 1000));
  return reader;
}

test("CPNL-0127 only going up leaves the end, and coming near it takes it up again", async (t) => {
  await t.test("is with the end from the beginning on", () => {
    assert.equal(new ReaderAtEnd(SLACK).stays, true);
  });

  await t.test(
    "stays when the text has grown before the word of our own scroll came",
    () => {
      const reader = readerAtEnd();
      reader.scrolled(box(680, 1200));
      assert.equal(reader.stays, true);
    },
  );

  await t.test("stays when only the text grew, and nothing moved", () => {
    const reader = readerAtEnd();
    reader.scrolled(box(600, 1200));
    assert.equal(reader.stays, true);
  });

  await t.test(
    "leaves the end by going up, and is left there however much is written",
    () => {
      const reader = readerAtEnd();
      reader.scrolled(box(500, 1000));
      assert.equal(reader.stays, false);
      reader.scrolled(box(520, 1400));
      assert.equal(reader.stays, false);
    },
  );

  await t.test("is with it again when the reader comes back to it", () => {
    const reader = readerAtEnd();
    reader.scrolled(box(300, 1000));
    assert.equal(reader.stays, false);
    reader.scrolled(box(590, 1000));
    assert.equal(reader.stays, true);
  });

  await t.test("does not leave it for the last line", () => {
    const reader = readerAtEnd();
    reader.scrolled(box(600 - SLACK + 1, 1000));
    assert.equal(reader.stays, true);
  });
});
