import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveReturnTo } from "./validator.util.ts";

test("DFND-0094 a path of this dashboard is followed with its query", () => {
  for (const path of ["/dashboard/products", "/authorize?code=WDJB-MJHT"])
    assert.equal(resolveReturnTo(path), path);
});

test("DFND-0095 an address that begins with two slashes, or holds a backslash, leads to /dashboard", () => {
  for (const address of [
    "//evil.example/authorize?code=WDJB-MJHT",
    "/\\evil.example",
    // The two slashes stand side by side once the browser has read them.
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
  ])
    assert.equal(resolveReturnTo(address), "/dashboard", address);
});

test("DFND-0096 a path without a slash in front leads to /dashboard", () => {
  assert.equal(resolveReturnTo("authorize?code=WDJB-MJHT"), "/dashboard");
});

test("DFND-0097 an address of another host leads to /dashboard", () => {
  for (const address of [
    "https://evil.example/authorize?code=WDJB-MJHT",
    "javascript:alert(1)",
  ])
    assert.equal(resolveReturnTo(address), "/dashboard", address);
});

test("DFND-0098 without a page to return to it is /dashboard", () => {
  for (const nothing of [null, ""])
    assert.equal(resolveReturnTo(nothing), "/dashboard");
});
