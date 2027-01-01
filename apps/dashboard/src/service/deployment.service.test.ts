import assert from "node:assert/strict";
import { test } from "node:test";

import type { PublishState } from "@frame/data/publish/publish.ts";

import { outcomeOf, phaseOf, publishRuns } from "./deployment.service.ts";

const address = "https://blue-cups.shop.example";
const publishedAt = new Date("2026-05-31T12:00:00Z");

function failedWith(text: string): PublishState {
  return {
    step: "failed",
    failure: { code: "sample.failed", text, paths: [], pathCount: 0 },
  };
}

test("each step of a publish has today's word for how far it is", () => {
  for (const [step, phase, runs] of [
    ["preparing", "building", false],
    ["waiting", "building", true],
    ["building", "building", true],
    ["starting", "staging", true],
    ["failed", "failed", false],
  ] as const) {
    for (const state of [{ step }, { step, address }]) {
      assert.equal(phaseOf(state), phase, step);
      assert.equal(publishRuns(state), runs, step);
    }
  }
  assert.equal(phaseOf({ step: "idle", address }), "running");
  assert.equal(phaseOf({ step: "idle", publishedAt }), "running");
  assert.equal(phaseOf({ step: "idle" }), "idle");
  assert.equal(phaseOf(null), "idle");
  assert.equal(publishRuns({ step: "idle", address }), false);
  assert.equal(publishRuns(null), false);
});

test("the end of a publish is told with its address or its reason, and a preparation counts for the window that pressed alone", () => {
  const live: PublishState = { step: "idle", address, publishedAt };
  const failure = { result: "failed", url: null, errorMessage: "No." };
  for (const step of ["waiting", "building", "starting"] as const) {
    const before: PublishState = { step };
    assert.deepEqual(outcomeOf(before, live, false), {
      result: "published",
      url: address,
      errorMessage: null,
    });
    assert.deepEqual(outcomeOf(before, { step: "idle", publishedAt }, false), {
      result: "published",
      url: null,
      errorMessage: null,
    });
    assert.deepEqual(outcomeOf(before, failedWith("No."), false), failure);
    assert.deepEqual(outcomeOf(before, failedWith(""), false), {
      result: "failed",
      url: null,
      errorMessage: null,
    });
  }

  const preparing: PublishState = { step: "preparing" };
  assert.equal(outcomeOf(preparing, failedWith("No."), false), null);
  assert.deepEqual(outcomeOf(preparing, failedWith("No."), true), failure);
  assert.equal(outcomeOf(null, failedWith("No."), false), null);
  assert.equal(
    outcomeOf({ step: "waiting" }, { step: "building" }, false),
    null,
  );
});
