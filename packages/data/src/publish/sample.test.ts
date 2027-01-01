import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault, type FaultKind } from "../fault.ts";
import type { SampleState } from "../sample-data.ts";
import { createPublishStore } from "./publish-store.ts";
import {
  goToSite,
  publishState,
  type DeploymentTold,
  type PublishState,
} from "./publish.ts";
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
    "publish-refused": ["idle", undefined, ADDRESS],
    "publish-package-off": ["idle", undefined, ADDRESS],
    "publish-running-elsewhere": ["idle", undefined, ADDRESS],
    "publish-answer-lost": ["idle", undefined, ADDRESS],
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

  const fault = (code: string, kind: FaultKind, text = "") =>
    new DataFault({ code, kind, text });
  await assert.rejects(
    samplePublish("publish-refused").prepare(),
    fault("board_history.no_version", "said-no", "Nothing was saved yet."),
  );
  await assert.rejects(
    samplePublish("publish-package-off").publish("id-1", "version-3"),
    fault("tenancy.package_off", "said-no", "The package of this shop is off."),
  );

  t.mock.timers.enable({
    apis: ["setTimeout", "Date"],
    now: Date.parse("2026-06-01T12:00:00Z"),
  });
  /** The answer of a call, which takes a moment of the clock. */
  const answerOf = <Answer>(call: Promise<Answer>) => {
    t.mock.timers.tick(1);
    return call;
  };
  /** The calls in this state, and what an open connection has told of them last. */
  const openIn = async (name: SampleState) => {
    const calls = samplePublish(name);
    let told: DeploymentTold | null = null;
    void calls.watchDeployment((next) => {
      told = next;
    }, new AbortController().signal);
    await answerOf(Promise.resolve());
    await new Promise<void>((over) => setImmediate(over));
    return {
      calls,
      last: () => told?.last ?? null,
      shown: () => publishState(told),
    };
  };
  const elsewhere = await openIn("publish-running-elsewhere");
  await assert.rejects(
    answerOf(elsewhere.calls.publish("id-1", "version-3")),
    fault("deployment.publication_running", "said-no"),
  );
  for (const step of ["waiting", "building", "starting", "idle"]) {
    assert.equal(elsewhere.shown().step, step);
    assert.ok(!["id-1", "publish-1"].includes(elsewhere.last()?.id ?? "id-1"));
    t.mock.timers.tick(1_000);
  }

  const lost = await openIn("publish-answer-lost");
  await assert.rejects(
    answerOf(lost.calls.publish("id-1", "version-3")),
    fault("unavailable", "no-answer"),
  );
  assert.equal(
    (await answerOf(lost.calls.readDeployment()))?.last?.id,
    "publish-1",
  );
  const begun = await answerOf(lost.calls.publish("id-1", "version-3"));
  assert.deepEqual([begun.id, begun.state], ["id-1", "waiting"]);
  assert.equal(lost.last(), begun);
  for (const step of ["building", "starting", "idle"]) {
    t.mock.timers.tick(1_000);
    assert.equal(lost.shown().step, step);
  }

  // The files that stop the publish stop the next one too.
  for (const name of ["publish-files", "publish-many-files"] as const) {
    const { calls, shown } = await openIn(name);
    const { failure: before } = shown();
    await answerOf(calls.prepare());
    assert.equal(shown().step, "preparing", name);
    t.mock.timers.tick(1_000);
    assert.equal(shown().step, "failed", name);
    assert.deepEqual(shown().failure, before, name);
  }

  const { store, connect } = createPublishStore(
    samplePublish("publish-cut"),
    () => "id-1",
  );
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
