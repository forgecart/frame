import assert from "node:assert/strict";
import { test } from "node:test";

import { groupDigits } from "./number-format.util.ts";

test("DFND-0010 a number stands in groups of three with a comma, with the decimals asked for and a minus in front", () => {
  for (const [value, decimals, text] of [
    [0, undefined, "0"],
    [999, undefined, "999"],
    [1284, undefined, "1,284"],
    [1_000_000, undefined, "1,000,000"],
    [-1284.5, 2, "-1,284.50"],
    [12.345, 1, "12.3"],
  ] as const) {
    assert.equal(groupDigits(value, decimals), text);
  }
});
