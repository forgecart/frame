import assert from "node:assert/strict";
import { test } from "node:test";

import { shownSoFar } from "./markdown-in-writing.ts";

/** What is tried, what was written so far, and what is shown of it. */
const PAIRS: readonly (readonly [string, string, string])[] = [
  ["two stars wait for a word", "It is **", "It is "],
  ["bold from the first letter", "It is **da", "It is **da**"],
  ["half of the closing stars", "It is **dark blue*", "It is **dark blue**"],
  ["closed by itself", "It is **dark blue**", "It is **dark blue**"],
  ["bold with italics in it", "It is ***da", "It is ***da***"],
  ["a space behind the last word", "It is **dark ", "It is **dark**"],
  ["struck out", "Now ~~old", "Now ~~old~~"],
  ["about so many", "It took ~20", "It took ~20"],
  ["code in a line", "Open `start_pa", "Open `start_pa`"],
  ["code that has only begun", "Open `", "Open "],
  ["stars in code are stars", "Use `a**b` and **c", "Use `a**b` and **c**"],
  ["a sum is no emphasis", "5*3 and 5 * 3", "5*3 and 5 * 3"],
  ["a name is no emphasis", "the start_page of", "the start_page of"],
  ["a harmless sign", "a \\* b \\", "a \\* b "],
  ["a link that is its words", "Open [the ord", "Open the ord"],
  [
    "a link that leads nowhere yet",
    "Open [the orders](/ord",
    "Open the orders",
  ],
  ["a link between its brackets", "Open [the orders]", "Open the orders"],
  ["a link", "Open [the orders](/orders)", "Open [the orders](/orders)"],
  ["a bold link", "Open **[the orders](/ord", "Open **the orders**"],
  ["brackets that are no link", "a [b] c", "a [b] c"],
  ["a picture", "![a chair](https://shop.example/c", "a chair"],
  ["a line break in a cell", "one<br", "one"],
  ["less than", "a < b", "a < b"],
  ["a heading without a word", "Hello\n\n##", "Hello\n\n"],
  ["a line of dashes under a line", "Hello\n--", "Hello\n"],
  ["a row of a list without a word", "- one\n- ", "- one\n"],
  ["a row that begins bold", "- one\n- **", "- one\n"],
  ["a number that may be a row", "1. one\n2", "1. one\n"],
  ["a box to tick", "- [ ] one\n- [x", "- [ ] one\n"],
  ["the first row of a table", "Here:\n\n| Name | Pri", "Here:\n\n"],
  ["a table without its dashes", "| Name | Price |\n|---|--", ""],
  ["a table", "| Name |\n|---|\n| **Ch", "| Name |\n|---|\n| **Ch**"],
  ["a block of code that begins", "So:\n```ht", "So:"],
  ["a block of code", "```html\n<p>**a", "```html\n<p>**a"],
  ["the end of a block of code", "```\na\n``", "```\na"],
  ["bold over two lines", "It is **dark\nblue", "It is **dark\nblue**"],
  ["an open mark in a block before", "a **b\n\nc", "a **b\n\nc"],
];

test("CPNL-0121 a half-written text is shown as it will look in the end", () => {
  assert.equal(PAIRS.length, 37);
  for (const [what, written, shown] of PAIRS) {
    assert.equal(shownSoFar(written), shown, what);
  }
});
