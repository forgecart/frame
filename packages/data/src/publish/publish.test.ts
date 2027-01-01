import assert from "node:assert/strict";
import { test } from "node:test";

import {
  goToSite,
  publishState,
  type DeploymentTold,
  type LastPublish,
  type Preparation,
} from "./publish.ts";

const ADDRESS = "https://blue-cups.shop.example";
const PUBLISHED_AT = new Date("2026-05-31T12:00:00Z");
const EARLIER = new Date("2026-06-01T08:00:00Z");
const STARTED_AT = new Date("2026-06-01T09:00:00Z");
const LATER = new Date("2026-06-01T09:00:00.001Z");
const SITE = { address: ADDRESS, publishedAt: PUBLISHED_AT };

const NOTHING_LIVE: DeploymentTold = {
  updatedAt: LATER,
  address: null,
  live: null,
  last: null,
  preparation: null,
  takenDown: false,
};
const LIVE: DeploymentTold = {
  ...NOTHING_LIVE,
  address: ADDRESS,
  live: { id: "publish-1", publishedAt: PUBLISHED_AT },
};

function last(
  state: LastPublish["state"],
  failure: LastPublish["failure"] = null,
): LastPublish {
  return {
    id: "publish-2",
    versionId: "version-2",
    state,
    startedAt: STARTED_AT,
    failure,
  };
}

function preparation(
  state: Preparation["state"],
  preparedAt: Date,
  more: Partial<Preparation> = {},
): Preparation {
  return {
    state,
    preparedAt,
    versionId: null,
    failure: null,
    withheldPaths: [],
    withheldCount: 0,
    ...more,
  };
}

test("PBTN-0001 each combination of the last publish, the preparation and what is live gives the one state that the table names", () => {
  const failure = { code: "build_failed", text: "The build failed." };
  const withheld = { withheldPaths: ["a.ts", "b.ts"], withheldCount: 2 };
  const idle = { step: "idle" };
  const failed = (told: object) => ({
    step: "failed",
    failure: { code: "", text: "", paths: [], pathCount: 0, ...told },
  });
  const files = { paths: ["a.ts", "b.ts"], pathCount: 2 };

  const table: [
    LastPublish | null,
    Preparation | null,
    { step: string; failure?: object },
  ][] = [
    // A publish that is on its way counts before every preparation.
    [last("waiting"), null, { step: "waiting" }],
    [last("building"), preparation("running", LATER), { step: "building" }],
    [
      last("starting"),
      preparation("failed", LATER, { failure }),
      { step: "starting" },
    ],
    [
      last("building"),
      preparation("ready", LATER, withheld),
      { step: "building" },
    ],
    // A preparation that runs, whenever it was asked for.
    [null, preparation("running", LATER), { step: "preparing" }],
    [last("live"), preparation("running", EARLIER), { step: "preparing" }],
    [
      last("failed", failure),
      preparation("running", LATER),
      { step: "preparing" },
    ],
    // A newer preparation that failed or left files out.
    [null, preparation("failed", EARLIER, { failure }), failed(failure)],
    [last("live"), preparation("failed", LATER), failed({})],
    [
      last("live"),
      preparation("failed", LATER, { failure, ...withheld }),
      failed({ ...failure, ...files }),
    ],
    [
      last("failed", failure),
      preparation("ready", LATER, withheld),
      failed(files),
    ],
    [
      last("live"),
      preparation("ready", LATER, {
        withheldPaths: ["a.ts"],
        withheldCount: 53,
      }),
      failed({ paths: ["a.ts"], pathCount: 53 }),
    ],
    // One that is ready and left nothing out, is not newer, or has a word that is not known stops nothing.
    [last("live"), preparation("ready", LATER), idle],
    [last("live"), preparation("failed", EARLIER, { failure }), idle],
    [last("live"), preparation("failed", STARTED_AT, { failure }), idle],
    [last("live"), preparation("ready", STARTED_AT, withheld), idle],
    [last("live"), preparation("newer", LATER, withheld), idle],
    [null, preparation("newer", LATER), idle],
    // The last publish failed.
    [last("failed", failure), null, failed(failure)],
    [last("failed"), null, failed({})],
    [
      last("failed", failure),
      preparation("ready", STARTED_AT, withheld),
      failed(failure),
    ],
    [last("failed", failure), preparation("ready", LATER), failed(failure)],
    // Everything else.
    [last("live"), null, idle],
    [last("replaced", failure), null, idle],
    [last("newer", failure), null, idle],
    [null, null, idle],
  ];
  for (const [index, [publish, prepared, expected]] of table.entries()) {
    const told = { last: publish, preparation: prepared };
    const row = `row ${index + 1}`;
    assert.deepEqual(publishState({ ...NOTHING_LIVE, ...told }), expected, row);
    assert.deepEqual(
      publishState({ ...LIVE, ...told }),
      { ...expected, ...SITE },
      row,
    );
  }

  assert.deepEqual(publishState(null), idle);
  // What the engine did not tell of the live site is missing, and not empty.
  assert.deepEqual(publishState({ ...LIVE, address: null }), {
    ...idle,
    publishedAt: PUBLISHED_AT,
  });
  assert.deepEqual(
    publishState({ ...LIVE, live: { id: "publish-1", publishedAt: null } }),
    { ...idle, address: ADDRESS },
  );
  assert.deepEqual(publishState({ ...NOTHING_LIVE, address: ADDRESS }), idle);
});

test("PBTN-0013 the address stays while a newer publish runs and after one that failed, and is gone once the site is taken down", () => {
  const steps: [string, Partial<DeploymentTold>][] = [
    ["idle", { last: last("live") }],
    ["preparing", { preparation: preparation("running", LATER) }],
    ["waiting", { last: last("waiting") }],
    ["building", { last: last("building") }],
    ["starting", { last: last("starting") }],
    ["failed", { last: last("failed") }],
  ];
  for (const [step, told] of steps) {
    const state = publishState({ ...LIVE, ...told });
    assert.equal(state.step, step);
    assert.equal(state.publishedAt, PUBLISHED_AT, step);
    assert.equal(goToSite(state), ADDRESS, step);

    const down = publishState({ ...LIVE, ...told, takenDown: true });
    assert.equal(down.step, step);
    assert.equal("address" in down, false, step);
    assert.equal("publishedAt" in down, false, step);
    assert.equal(goToSite(down), null, step);
  }
  assert.equal(goToSite(null), null);
});
