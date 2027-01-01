import assert from "node:assert/strict";
import { test } from "node:test";

import { withSentence } from "./box-sentence.ts";

test("CPNL-0090 a prepared sentence stands in the box once, without the blanks around it, behind what was typed", () => {
  assert.equal(withSentence("", " make it blue "), "make it blue");
  assert.equal(withSentence("  ", "make it blue"), "make it blue");

  const both = withSentence("make it blue", "and larger");
  assert.equal(both, "make it blue\nand larger");
  assert.equal(withSentence(both, "and larger"), both);
  assert.equal(withSentence(both, " and larger\n"), both);
  assert.equal(withSentence("make it blue", "make it blue"), "make it blue");

  for (const typed of ["", "  ", "make it blue", "make it blue\n"]) {
    assert.equal(withSentence(typed, ""), typed);
    assert.equal(withSentence(typed, " \n "), typed);
  }
});

test("a sentence has a line of its own, and nothing of what was typed changes", () => {
  assert.equal(
    withSentence("  make it blue \n", "and larger"),
    "  make it blue \nand larger",
  );
  // The end of a line, or a line further up, is not the last line.
  assert.equal(withSentence("and larger", "larger"), "and larger\nlarger");
  assert.equal(
    withSentence("larger\nand blue", "larger"),
    "larger\nand blue\nlarger",
  );
});
