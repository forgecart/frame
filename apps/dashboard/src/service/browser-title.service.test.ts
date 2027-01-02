import assert from "node:assert/strict";
import { test } from "node:test";

import { titleOf } from "./browser-title.service.ts";

test("the tab says the names of the open page, the closest first, and the product behind them once", () => {
  assert.equal(titleOf(["Orders"]), "Orders · ForgeCart");
  assert.equal(
    titleOf(["General", "Settings"]),
    "General · Settings · ForgeCart",
  );
  assert.equal(titleOf(["Welcome to ForgeCart"]), "Welcome to ForgeCart");
  assert.equal(titleOf([]), "ForgeCart");
});
