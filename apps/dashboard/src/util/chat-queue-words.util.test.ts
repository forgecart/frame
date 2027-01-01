import assert from "node:assert/strict";
import { test } from "node:test";

import {
  queueAnnouncement,
  queueHeadLine,
  waitWords,
} from "./chat-queue-words.util.ts";

test("CPNL-0220 the head line says how many wait and when they go, and the reason says for what the first one waits", () => {
  const heads = [
    [0, false, false, null],
    [0, true, true, null],
    [2, false, true, "2 waiting — they go on after this."],
    [2, true, true, "2 waiting — they go on after this."],
    [2, true, false, "Queued · 2"],
    [2, false, false, "Queued · 2 — sends when the assistant finishes"],
  ] as const;
  for (const [waiting, hasReason, isStopping, said] of heads)
    assert.equal(queueHeadLine({ waiting, hasReason, isStopping }), said);

  const oneBefore =
    "Waiting — the assistant finishes another request of your store first.";
  const gettingReady =
    "Waiting — your workspace and the assistant are getting ready.";
  const reasons = [
    ["none", 0, null],
    ["none", 3, null],
    ["other-run", 0, oneBefore],
    ["other-run", 1, oneBefore],
    ["other-run", 3, "Waiting — 3 other requests of your store come first."],
    ["workspace", 0, gettingReady],
    ["workspace", 3, gettingReady],
  ] as const;
  for (const [wait, earlier, said] of reasons)
    assert.equal(waitWords(wait, earlier), said);
});

test("CPNL-0221 a message that was taken back is not said to be sent", () => {
  const none = () => false;
  const first = (id: string) => id === "first";

  assert.equal(
    queueAnnouncement(["first"], ["first", "second"], none),
    "Message queued, 2 waiting",
  );
  assert.equal(
    queueAnnouncement(["first", "second"], ["second"], none),
    "Queued message sent",
  );
  assert.equal(
    queueAnnouncement(["first", "second"], ["second"], first),
    "Queued message removed",
  );
  // One that still waits has not left, whatever became of it.
  assert.equal(
    queueAnnouncement(["first", "second"], ["first"], first),
    "Queued message sent",
  );
  assert.equal(
    queueAnnouncement(["first", "second"], ["first", "second"], first),
    null,
  );
  assert.equal(queueAnnouncement(["first"], ["second"], first), null);
});
