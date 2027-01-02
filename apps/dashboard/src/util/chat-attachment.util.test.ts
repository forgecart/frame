import assert from "node:assert/strict";
import { test } from "node:test";

import { admitBatch } from "./chat-attachment.util.ts";

test("CPNL-0271 a batch is judged as a whole and has one reason", () => {
  assert.equal(admitBatch([], 0), null);
  assert.equal(admitBatch(["image/png", "image/gif"], 2), null);
  assert.equal(
    admitBatch(["image/png", "image/gif", "image/webp"], 2),
    "tooMany",
  );
  assert.equal(admitBatch(["image/png"], 4), "tooMany");

  assert.equal(admitBatch(["image/png", null], 0), "wrongKind");
  assert.equal(admitBatch(["image/png", null, "image/jpeg"], 2), "tooMany");
});
