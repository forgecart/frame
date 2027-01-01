import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DataFault } from "../fault.ts";
import { createPublishStore } from "./publish-store.ts";
import type { DeploymentTold, LastPublish, PublishCalls } from "./publish.ts";

const ADDRESS = "https://blue-cups.shop.example";
const PUBLISHED_AT = new Date("2026-05-31T12:00:00Z");
const SITE = { address: ADDRESS, publishedAt: PUBLISHED_AT };
const NOTHING = { state: null, locked: true };

/** What the engine tells at this minute, with a live site and a last publish in `state`. */
function toldAt(
  minute: number,
  state: LastPublish["state"],
  more: Partial<DeploymentTold> = {},
): DeploymentTold {
  return {
    updatedAt: new Date(Date.UTC(2026, 5, 1, 9, minute)),
    address: ADDRESS,
    live: { id: "publish-1", publishedAt: PUBLISHED_AT },
    last: {
      id: "publish-2",
      versionId: "version-2",
      state,
      startedAt: new Date("2026-06-01T09:00:00Z"),
      failure: null,
    },
    preparation: null,
    takenDown: false,
    ...more,
  };
}

/** The same with a preparation that runs since `second`. */
function preparingAt(minute: number, second: number): DeploymentTold {
  return toldAt(minute, "live", {
    preparation: {
      state: "running",
      preparedAt: new Date(Date.UTC(2026, 5, 1, 9, 0, second)),
      versionId: null,
      failure: null,
      withheldPaths: [],
      withheldCount: 0,
    },
  });
}

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

/** A page whose connections the test answers and ends, on a clock that it moves. */
function pageOf(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const connections: {
    take: Parameters<PublishCalls["watchDeployment"]>[0];
    signal: AbortSignal;
    end: PromiseWithResolvers<void>;
  }[] = [];
  const calls: PublishCalls = {
    watchDeployment(take, signal) {
      const end = Promise.withResolvers<void>();
      connections.push({ take, signal, end });
      return end.promise;
    },
  };
  const { store, connect } = createPublishStore(calls);
  return {
    connect,
    connections,
    known: store.getState,
    step: () => store.getState().state?.step,
    tell: (told: DeploymentTold | null) =>
      connections.at(-1)?.take(told, "following"),
    /** Ends the newest connection, with a fault or without one. */
    async end(fault?: Error) {
      const end = connections.at(-1)?.end;
      if (fault === undefined) end?.resolve();
      else end?.reject(fault);
      await settled();
    },
    wait: (ms: number) => t.mock.timers.tick(ms),
  };
}

test("PBTN-0002 the first telling says at once whether something is live, where, and whether a publish runs; until then the state is null and locked", (t) => {
  const { connect, known, tell } = pageOf(t);
  assert.deepEqual(known(), NOTHING);
  connect(true);
  assert.deepEqual(known(), NOTHING);

  tell(toldAt(1, "building"));
  assert.deepEqual(known(), {
    state: { step: "building", ...SITE },
    locked: true,
  });
  tell(toldAt(2, "waiting"));
  assert.equal(known().locked, true);
  tell(toldAt(3, "starting"));
  assert.equal(known().locked, true);
  tell(toldAt(4, "failed"));
  assert.equal(known().state?.step, "failed");
  assert.equal(known().locked, false);
  tell(toldAt(5, "live"));
  assert.deepEqual(known(), {
    state: { step: "idle", ...SITE },
    locked: false,
  });
});

test("a telling that was overtaken takes nothing back", (t) => {
  const { connect, known, step, tell } = pageOf(t);
  connect(true);
  tell(null);
  assert.deepEqual(known(), { state: { step: "idle" }, locked: false });

  tell(toldAt(5, "starting"));
  tell(toldAt(4, "building"));
  assert.equal(step(), "starting");
  tell(toldAt(5, "live"));
  assert.equal(step(), "idle");
  tell(null);
  assert.deepEqual(known(), {
    state: { step: "idle", ...SITE },
    locked: false,
  });
});

test("a connection that ends is opened again after a while, and not once the session is over", async (t) => {
  const page = pageOf(t);
  const { connect, connections, known, end, tell, wait } = page;
  const disconnect = connect(true);
  tell(toldAt(1, "building"));
  const before = known();

  const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });
  const saidNo = new DataFault({ code: "permission_denied", kind: "said-no" });
  const ends: [number, Error?][] = [
    [1_000, noAnswer],
    [2_000, saidNo],
    [4_000],
    [8_000, new Error("something else")],
    [15_000, noAnswer],
    [15_000, saidNo],
  ];
  for (const [index, [pause, fault]] of ends.entries()) {
    await end(fault);
    wait(pause - 1);
    assert.equal(connections.length, index + 1);
    wait(1);
    assert.equal(connections.length, index + 2);
    assert.deepEqual(known(), before);
  }

  // Nobody listens any more, so nothing is opened; whoever comes next begins to count anew.
  await end(noAnswer);
  disconnect();
  wait(60_000);
  assert.equal(connections.length, 7);
  // The same for one that ends because its last listener went.
  connect(true)();
  await end();
  wait(60_000);
  assert.equal(connections.length, 8);
  const disconnectNext = connect(true);
  assert.equal(connections.length, 9);
  await end(noAnswer);
  wait(1_000);
  assert.equal(connections.length, 10);

  await end(new DataFault({ code: "unauthenticated", kind: "refused" }));
  wait(60_000);
  assert.equal(connections.length, 10);
  assert.deepEqual(known(), before);
  disconnectNext();
  connect(true);
  assert.equal(connections.length, 10);
});

test("a preparation that runs for 3 minutes counts as over", (t) => {
  const { connect, known, step, tell, wait } = pageOf(t);
  const disconnect = connect(true);
  tell(preparingAt(1, 10));
  wait(100_000);
  // The same one, told once more, does not count anew.
  tell(preparingAt(2, 10));
  wait(79_999);
  assert.equal(step(), "preparing");
  assert.equal(known().locked, true);
  wait(1);
  assert.deepEqual(known(), {
    state: { step: "idle", ...SITE },
    locked: false,
  });
  tell(preparingAt(3, 10));
  assert.equal(step(), "idle");

  tell(preparingAt(4, 20));
  assert.equal(step(), "preparing");
  assert.equal(known().locked, true);

  // While nobody listens no timer runs, and the time counts all the same.
  disconnect();
  wait(180_000);
  assert.equal(step(), "preparing");
  connect(true);
  assert.equal(step(), "idle");
});

test("PBTN-0011 two parts that draw from the state share one connection; it ends when the last of them is gone, and nothing is asked without somebody to ask or without the right to read", (t) => {
  const { connect, connections, known, tell } = pageOf(t);
  connect(false)();
  assert.equal(connections.length, 0);
  assert.deepEqual(known(), NOTHING);

  const first = connect(true);
  const second = connect(true);
  const without = connect(false);
  assert.equal(connections.length, 1);
  tell(toldAt(1, "building"));
  const before = known();

  first();
  first();
  without();
  assert.equal(connections[0].signal.aborted, false);
  second();
  assert.equal(connections[0].signal.aborted, true);
  // What is known stays, and a connection that has ended tells nothing more.
  tell(toldAt(2, "live"));
  assert.equal(known(), before);

  connect(true);
  assert.equal(connections.length, 2);
  assert.equal(connections[1].signal.aborted, false);

  const nobody = createPublishStore(null);
  nobody.connect(true)();
  assert.deepEqual(nobody.store.getState(), NOTHING);
});
