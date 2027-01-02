import assert from "node:assert/strict";
import { test } from "node:test";

import { originOf } from "./chat-origin.util.ts";

test("CPNL-0034 a message names the path of the page in view and never its query", () => {
  assert.deepEqual(originOf("/dashboard/settings?tab=general#top"), {
    path: "/dashboard/settings",
    liveVersion: null,
  });
  assert.equal(originOf("/dashboard#top").path, "/dashboard");

  // The bytes are counted, and not the signs: the last sign here has two of them.
  const longest = `/${"a".repeat(511)}`;
  assert.equal(originOf(longest).path, longest);
  assert.equal(originOf(`${longest}?tab=general`).path, longest);
  assert.equal(originOf(`${longest}a`).path, null);
  assert.equal(originOf(`/${"a".repeat(510)}ä`).path, null);

  for (const url of [null, "", "dashboard", "https://shop.example/dashboard"])
    assert.deepEqual(originOf(url), { path: null, liveVersion: null });
});
