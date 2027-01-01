import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import type { SampleState } from "../sample-data.ts";
import { createPublishStore } from "./publish-store.ts";
import { goToSite, publishState, type PublishState } from "./publish.ts";
import { PUBLISH_STATES, samplePublish } from "./sample.ts";

const ADDRESS = "https://blue-cups.shop.example";

/** What the first connection in this state tells first. Then it is ended. */
async function firstOf(state: SampleState): Promise<PublishState> {
  const own = new AbortController();
  const states: PublishState[] = [];
  await samplePublish(state).watchDeployment((told) => {
    states.push(publishState(told));
    own.abort();
  }, own.signal);
  assert.equal(states.length, 1);
  return states[0];
}

test("each state of the sample shows the publish that its name says", async (t) => {
  const table: Record<
    (typeof PUBLISH_STATES)[number],
    [step: string, files: number | undefined, address: string | null]
  > = {
    "publish-never": ["idle", undefined, null],
    "publish-live": ["idle", undefined, ADDRESS],
    "publish-waiting": ["waiting", undefined, ADDRESS],
    "publish-building": ["building", undefined, ADDRESS],
    "publish-starting": ["starting", undefined, ADDRESS],
    "publish-failed": ["failed", 0, ADDRESS],
    "publish-failed-first": ["failed", 0, null],
    "publish-files": ["failed", 3, ADDRESS],
    "publish-many-files": ["failed", 53, ADDRESS],
    "publish-cut": ["building", undefined, ADDRESS],
    "publish-read-only": ["idle", undefined, ADDRESS],
    "publish-not-allowed": ["idle", undefined, ADDRESS],
  };
  for (const name of PUBLISH_STATES) {
    const state = await firstOf(name);
    assert.deepEqual(
      [state.step, state.failure?.pathCount, goToSite(state)],
      table[name],
      name,
    );
  }
  const failure = {
    code: "sample.build_failed",
    text: "The site could not be built.",
    paths: [],
    pathCount: 0,
  };
  assert.deepEqual((await firstOf("publish-failed")).failure, failure);
  assert.deepEqual((await firstOf("publish-failed-first")).failure, failure);
  assert.equal((await firstOf("publish-files")).failure?.paths.length, 3);
  assert.equal((await firstOf("publish-many-files")).failure?.paths.length, 50);

  // The other states of the cookie: a site, none, or the fault of every other call.
  for (const name of ["signed-in", "without-rights"] as const)
    assert.equal(goToSite(await firstOf(name)), ADDRESS, name);
  for (const name of ["second-person", "shop-without-name"] as const)
    assert.deepEqual(await firstOf(name), { step: "idle" }, name);
  for (const [name, kind] of [
    ["signed-out", "refused"],
    ["refused", "refused"],
    ["no-answer", "no-answer"],
  ] as const)
    await assert.rejects(
      firstOf(name),
      (fault) => fault instanceof DataFault && fault.kind === kind,
      name,
    );

  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { store, connect } = createPublishStore(samplePublish("publish-cut"));
  const wait = async (ms: number) => {
    t.mock.timers.tick(ms);
    await new Promise<void>((over) => setImmediate(over));
  };
  const disconnect = connect(true);
  await wait(1);
  assert.equal(store.getState().state?.step, "building");
  // The connection ends after a second, and is opened again after one more.
  await wait(1_000);
  assert.equal(store.getState().state?.step, "building");
  await wait(1_000);
  await wait(1);
  assert.equal(store.getState().state?.step, "idle");
  assert.equal(goToSite(store.getState().state), ADDRESS);
  disconnect();
});
