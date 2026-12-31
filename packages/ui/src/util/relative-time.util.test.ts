import assert from "node:assert/strict";
import { test } from "node:test";

import { relativeTimeSince } from "./relative-time.util.ts";

const NOW = new Date("2026-06-01T12:00:00.000Z").getTime();

const secondsAgo = (seconds: number): number => NOW - seconds * 1000;

test("DFND-0007 an age below five seconds, and a time that lies ahead, reads just now", () => {
  assert.equal(relativeTimeSince(NOW, NOW), "just now");
  assert.equal(relativeTimeSince(secondsAgo(4), NOW), "just now");
  assert.equal(relativeTimeSince(NOW + 10_000, NOW), "just now");
});

test("DFND-0008 an age reads in seconds, then in minutes, then in hours", () => {
  assert.equal(relativeTimeSince(secondsAgo(12), NOW), "12s ago");
  assert.equal(relativeTimeSince(secondsAgo(3 * 60), NOW), "3m ago");
  assert.equal(relativeTimeSince(secondsAgo(5 * 3600), NOW), "5h ago");
});

test("DFND-0009 an age above 24 hours reads in whole days", () => {
  assert.equal(relativeTimeSince(secondsAgo(26 * 3600), NOW), "1d ago");
  assert.equal(relativeTimeSince(secondsAgo(3 * 24 * 3600), NOW), "3d ago");
});
