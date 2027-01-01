import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DataFault } from "../fault.ts";
import { createPublishStore } from "./publish-store.ts";
import type {
  DeploymentTold,
  LastPublish,
  Preparation,
  PublishCalls,
} from "./publish.ts";

const ADDRESS = "https://blue-cups.shop.example";
const PUBLISHED_AT = new Date("2026-05-31T12:00:00Z");
const SITE = { address: ADDRESS, publishedAt: PUBLISHED_AT };
const NOTHING = { state: null, locked: true, refusal: null };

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

/** A preparation that was asked for at `second`. */
function preparation(
  state: Preparation["state"],
  second: number,
  more: Partial<Preparation> = {},
): Preparation {
  return {
    state,
    preparedAt: new Date(Date.UTC(2026, 5, 1, 9, 0, second)),
    versionId: null,
    failure: null,
    withheldPaths: [],
    withheldCount: 0,
    ...more,
  };
}

/** The same with a preparation that runs since `second`. */
function preparingAt(minute: number, second: number): DeploymentTold {
  return toldAt(minute, "live", {
    preparation: preparation("running", second),
  });
}

/** The same with a preparation that saved `versionId`. */
function readyAt(
  minute: number,
  second: number,
  versionId: string,
): DeploymentTold {
  return toldAt(minute, "live", {
    preparation: preparation("ready", second, { versionId }),
  });
}

/** The last publish with this id, started after the one of `toldAt`. */
function publishOf(id: string, state: LastPublish["state"]): LastPublish {
  return {
    id,
    versionId: "v2",
    state,
    startedAt: new Date("2026-06-01T09:00:30Z"),
    failure: null,
  };
}

const NO_ANSWER = new DataFault({ code: "unavailable", kind: "no-answer" });
const RUNS_ELSEWHERE = new DataFault({
  code: "deployment.publication_running",
  kind: "said-no",
});

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

/** A window whose connections and calls the test answers. Its ids are `id-1`, `id-2` and so on. */
function windowOf() {
  const connections: {
    take: Parameters<PublishCalls["watchDeployment"]>[0];
    signal: AbortSignal;
    end: PromiseWithResolvers<void>;
  }[] = [];
  /** What was asked beside the connections, in one line each. */
  const asked: string[] = [];
  let answer: (told: unknown) => void = () => {};
  let fail: (fault: unknown) => void = () => {};
  /** Writes the call down, and waits for the test to answer it. */
  function ask<Answer>(...words: string[]): Promise<Answer> {
    asked.push(words.join(" "));
    return new Promise<Answer>((over, refuse) => {
      answer = (told) => over(told as Answer);
      fail = refuse;
    });
  }
  const calls: PublishCalls = {
    watchDeployment(take, signal) {
      const end = Promise.withResolvers<void>();
      connections.push({ take, signal, end });
      return end.promise;
    },
    prepare: () => ask("prepare"),
    publish: (id, versionId) => ask("publish", id, versionId),
    readDeployment: () => ask("read"),
  };
  let ids = 0;
  const { store, connect, press } = createPublishStore(
    calls,
    () => `id-${(ids += 1)}`,
  );
  return {
    store,
    connect,
    press,
    connections,
    asked,
    known: store.getState,
    step: () => store.getState().state?.step,
    tell: (told: DeploymentTold | null) =>
      connections.at(-1)?.take(told, "following"),
    /** Answers the call that was asked last. */
    async answer(told: DeploymentTold | LastPublish | null) {
      answer(told);
      await settled();
    },
    /** Lets the call that was asked last fail. */
    async fail(fault: Error) {
      fail(fault);
      await settled();
    },
    /** Ends the newest connection, with a fault or without one. */
    async end(fault?: Error) {
      const end = connections.at(-1)?.end;
      if (fault === undefined) end?.resolve();
      else end?.reject(fault);
      await settled();
    },
  };
}

/** The same on a clock that the test moves. */
function pageOf(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  return { ...windowOf(), wait: (ms: number) => t.mock.timers.tick(ms) };
}

/** A page that is open and free, whose press has come to the call `publish` with `id-1` and `v2`. */
async function publishingPageOf(t: TestContext) {
  const page = pageOf(t);
  page.connect(true);
  page.tell(toldAt(1, "live"));
  void page.press();
  await page.answer(readyAt(2, 10, "v2"));
  assert.deepEqual(page.asked, ["prepare", "publish id-1 v2"]);
  return page;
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
    refusal: null,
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
    refusal: null,
  });
});

test("a telling that was overtaken takes nothing back", (t) => {
  const { connect, known, step, tell } = pageOf(t);
  connect(true);
  tell(null);
  assert.deepEqual(known(), {
    state: { step: "idle" },
    locked: false,
    refusal: null,
  });

  tell(toldAt(5, "starting"));
  tell(toldAt(4, "building"));
  assert.equal(step(), "starting");
  tell(toldAt(5, "live"));
  assert.equal(step(), "idle");
  tell(null);
  assert.deepEqual(known(), {
    state: { step: "idle", ...SITE },
    locked: false,
    refusal: null,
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
    refusal: null,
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

test("PBTN-0011 two parts that draw from the state share one connection; it ends when the last of them is gone, and nothing is asked without somebody to ask or without the right to read", async (t) => {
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

  const nobody = createPublishStore(null, () => "id-1");
  nobody.connect(true)();
  await nobody.press();
  assert.deepEqual(nobody.store.getState(), NOTHING);
});

test("PBTN-0003 the button is locked from the press on and without a gap until the state of that publish says otherwise", async (t) => {
  const { store, connect, press, asked, known, tell, answer } = pageOf(t);
  connect(true);
  tell(toldAt(1, "failed"));
  assert.equal(known().locked, false);

  const seen: [string | undefined, boolean][] = [];
  const stop = store.subscribe(({ state, locked }) => {
    seen.push([state?.step, locked]);
  });
  const over = press();
  // At once, with the site that is live and without the failure of the publish before.
  assert.deepEqual(known(), {
    state: { step: "preparing", ...SITE },
    locked: true,
    refusal: null,
  });
  const failed = { last: toldAt(1, "failed").last };
  const prepared = (state: Preparation["state"], more = {}) => ({
    ...failed,
    preparation: preparation(state, 10, more),
  });
  await answer(toldAt(2, "failed", prepared("running")));
  tell(toldAt(3, "failed", prepared("ready", { versionId: "v2" })));
  await settled();
  assert.deepEqual(asked, ["prepare", "publish id-1 v2"]);
  await answer(publishOf("id-1", "waiting"));
  await over;
  assert.equal(known().state?.step, "waiting");
  // A telling that does not know of the publish yet takes nothing back.
  tell(toldAt(4, "failed", prepared("ready", { versionId: "v2" })));
  assert.equal(known().state?.step, "waiting");
  tell(toldAt(5, "building", { last: publishOf("id-1", "building") }));
  stop();

  assert.ok(seen.length >= 6);
  for (const [step, locked] of seen) {
    assert.equal(locked, true);
    assert.ok(step !== "failed" && step !== "idle", step);
  }
  assert.equal(seen.at(-1)?.[0], "building");

  tell(toldAt(6, "live", { last: publishOf("id-1", "live") }));
  assert.deepEqual(known(), {
    state: { step: "idle", ...SITE },
    locked: false,
    refusal: null,
  });
  assert.equal(asked.length, 2);
});

test("PBTN-0004 when the engine refuses a press the button is free again and the reason is kept", async (t) => {
  const { connect, press, asked, known, step, tell, wait, answer, fail } =
    pageOf(t);
  connect(true);
  tell(toldAt(1, "live"));
  const first = new DataFault({ code: "no_version", kind: "said-no" });
  const overFirst = press();
  await fail(first);
  await overFirst;
  assert.deepEqual(asked, ["prepare"]);
  assert.equal(known().refusal, first);
  assert.equal(known().locked, false);

  const second = new DataFault({ code: "package_off", kind: "said-no" });
  const overSecond = press();
  await answer(readyAt(2, 10, "v2"));
  await fail(second);
  await overSecond;
  wait(60_000);
  assert.deepEqual(asked, ["prepare", "prepare", "publish id-2 v2"]);
  assert.equal(known().refusal, second);
  assert.equal(known().locked, false);
  assert.equal(step(), "idle");
});

test("PBTN-0005 a press publishes the version that its own preparation named, and no older or newer one", async (t) => {
  const page = pageOf(t);
  const { connect, press, connections, asked, known, tell, wait } = page;
  const disconnect = connect(true);
  tell(readyAt(1, 10, "v1"));
  void press();
  // Still the older one.
  tell(readyAt(2, 10, "v1"));
  await page.answer(preparingAt(3, 20));
  disconnect();
  assert.equal(connections[0].signal.aborted, false);
  // The connection is opened again for the press alone.
  await page.end(NO_ANSWER);
  wait(1_000);
  assert.equal(connections.length, 2);
  assert.deepEqual(asked, ["prepare"]);

  tell(readyAt(4, 20, "v2"));
  tell(readyAt(5, 30, "v3"));
  await settled();
  assert.deepEqual(asked, ["prepare", "publish id-1 v2"]);
  assert.equal(connections[1].signal.aborted, false);
  await page.answer(publishOf("id-1", "waiting"));
  assert.equal(connections[1].signal.aborted, true);
  assert.equal(known().state?.step, "waiting");
  assert.equal(asked.length, 2);
});

test("a version that another preparation saved is not published, also when the one of the press is never told to be over", async (t) => {
  const { connect, press, asked, known, tell, wait, answer } = pageOf(t);
  connect(true);
  tell(toldAt(1, "live"));
  void press();
  await answer(preparingAt(2, 20));
  tell(readyAt(3, 30, "v3"));
  await settled();
  assert.deepEqual(asked, ["prepare"]);
  assert.equal(known().locked, true);

  wait(180_000);
  await settled();
  assert.deepEqual(asked, ["prepare"]);
  assert.equal(known().refusal?.kind, "no-answer");
  assert.equal(known().locked, false);
});

test("what the connection tells before an answer comes counts, and the answer takes nothing of it back", async (t) => {
  const { connect, press, asked, step, tell, answer } = pageOf(t);
  connect(true);
  tell(toldAt(1, "live"));
  void press();
  tell(readyAt(3, 10, "v2"));
  await answer(preparingAt(2, 10));
  assert.deepEqual(asked, ["prepare", "publish id-1 v2"]);

  tell(toldAt(4, "building", { last: publishOf("id-1", "building") }));
  await answer(publishOf("id-1", "waiting"));
  assert.equal(step(), "building");
});

test("PBTN-0006 a lost answer is looked up, and a publish that did begin is shown and not told as a failure", async (t) => {
  const { press, asked, known, step, tell, answer, fail } =
    await publishingPageOf(t);
  await fail(NO_ANSWER);
  assert.equal(known().locked, true);
  await answer(toldAt(3, "building", { last: publishOf("id-1", "building") }));
  assert.deepEqual(asked, ["prepare", "publish id-1 v2", "read"]);
  assert.equal(step(), "building");
  assert.equal(known().refusal, null);
  assert.equal(known().locked, true);

  tell(toldAt(4, "live", { last: publishOf("id-1", "live") }));
  void press();
  await answer(readyAt(5, 20, "v3"));
  await fail(NO_ANSWER);
  await fail(new DataFault({ code: "internal", kind: "said-no" }));
  assert.deepEqual(asked.slice(3), ["prepare", "publish id-2 v3", "read"]);
  assert.equal(known().refusal, NO_ANSWER);
  assert.equal(known().locked, false);
});

test("a publish that the connection tells of is not told as a failure, also when its answer and the reading are lost", async (t) => {
  const { asked, known, step, tell, fail } = await publishingPageOf(t);
  tell(toldAt(3, "building", { last: publishOf("id-1", "building") }));
  await fail(NO_ANSWER);
  await fail(NO_ANSWER);
  assert.deepEqual(asked, ["prepare", "publish id-1 v2", "read"]);
  assert.equal(known().refusal, null);
  assert.equal(step(), "building");
});

test("a reading that was overtaken still says that the publish began", async (t) => {
  const { asked, known, step, tell, answer, fail } = await publishingPageOf(t);
  await fail(NO_ANSWER);
  tell(toldAt(4, "live", { last: publishOf("else", "live") }));
  await answer(toldAt(3, "failed", { last: publishOf("id-1", "failed") }));
  assert.deepEqual(asked, ["prepare", "publish id-1 v2", "read"]);
  assert.equal(known().refusal, null);
  assert.equal(step(), "idle");
});

test("PBTN-0007 a press within 60 seconds of a lost answer asks for the same publish, and a later one begins anew", async (t) => {
  const { press, asked, known, tell, wait, answer, fail } =
    await publishingPageOf(t);
  const last = () => asked.at(-1);
  await fail(NO_ANSWER);
  await answer(readyAt(2, 10, "v2"));
  assert.equal(known().refusal, NO_ANSWER);

  wait(60_000);
  void press();
  assert.equal(known().refusal, null);
  assert.equal(known().state?.step, "preparing");
  await settled();
  assert.equal(last(), "publish id-1 v2");
  await fail(NO_ANSWER);
  await fail(NO_ANSWER);

  wait(60_001);
  void press();
  assert.equal(last(), "prepare");
  await answer(readyAt(3, 20, "v3"));
  assert.equal(last(), "publish id-2 v3");
  await fail(NO_ANSWER);
  await fail(NO_ANSWER);

  // It did begin, and failed.
  wait(10_000);
  tell(toldAt(4, "failed", { last: publishOf("id-2", "failed") }));
  assert.equal(known().refusal, null);
  void press();
  assert.equal(last(), "prepare");
  await answer(readyAt(5, 40, "v4"));
  assert.equal(last(), "publish id-3 v4");

  // What the engine refused is not asked for again either.
  await fail(NO_ANSWER);
  await fail(NO_ANSWER);
  void press();
  await settled();
  assert.equal(last(), "publish id-3 v4");
  await fail(new DataFault({ code: "package_off", kind: "said-no" }));
  void press();
  assert.equal(last(), "prepare");
});

test("PBTN-0008 after a lost answer to the preparation the button is free once none runs, and the next press prepares again", async (t) => {
  const { connect, press, asked, known, step, tell, fail } = pageOf(t);
  connect(true);
  tell(toldAt(1, "live"));
  void press();
  tell(preparingAt(2, 10));
  await fail(NO_ANSWER);
  assert.equal(known().refusal, NO_ANSWER);
  assert.equal(step(), "preparing");
  assert.equal(known().locked, true);

  tell(readyAt(3, 10, "v2"));
  await settled();
  assert.equal(known().refusal, NO_ANSWER);
  assert.equal(step(), "idle");
  assert.equal(known().locked, false);
  void press();
  assert.deepEqual(asked, ["prepare", "prepare"]);
});

test("PBTN-0009 a preparation that is not over after 3 minutes ends the press, and the button is free in every window", async (t) => {
  const page = pageOf(t);
  const other = windowOf();
  for (const { connect, tell } of [page, other]) {
    connect(true);
    tell(toldAt(1, "live"));
  }
  void page.press();
  // The connection is faster than the answer, and the time counts from there.
  for (const { tell } of [page, other]) tell(preparingAt(2, 10));
  page.wait(5_000);
  await page.answer(preparingAt(2, 10));
  page.wait(174_999);
  await settled();
  for (const { known } of [page, other]) assert.equal(known().locked, true);
  assert.equal(page.known().refusal, null);

  page.wait(1);
  await settled();
  for (const { known, step } of [page, other]) {
    assert.equal(known().locked, false);
    assert.equal(step(), "idle");
  }
  assert.equal(page.known().refusal?.kind, "no-answer");
  assert.equal(page.known().refusal?.code, "unavailable");
  assert.equal(other.known().refusal, null);
  assert.deepEqual(page.asked, ["prepare"]);

  // A word that is not known is not over either.
  void page.press();
  await page.answer(
    toldAt(3, "live", { preparation: preparation("newer", 20) }),
  );
  page.wait(179_999);
  await settled();
  assert.equal(page.step(), "preparing");
  page.wait(1);
  await settled();
  assert.equal(page.known().locked, false);
  assert.equal(page.known().refusal?.kind, "no-answer");
});

test("PBTN-0010 a press that comes second shows the publish that runs and tells no failure", async (t) => {
  const { press, asked, known, step, tell, answer, fail } =
    await publishingPageOf(t);
  await fail(RUNS_ELSEWHERE);
  await answer(toldAt(3, "building", { last: publishOf("else", "building") }));
  assert.deepEqual(asked, ["prepare", "publish id-1 v2", "read"]);
  assert.equal(known().refusal, null);
  assert.equal(step(), "building");
  assert.equal(known().locked, true);
  tell(toldAt(4, "live", { last: publishOf("else", "live") }));
  assert.equal(step(), "idle");
  assert.equal(known().locked, false);

  // The preparation can be refused like this too. Only a reading that fails is told.
  void press();
  await fail(RUNS_ELSEWHERE);
  await fail(NO_ANSWER);
  assert.deepEqual(asked.slice(3), ["prepare", "read"]);
  assert.equal(known().refusal, NO_ANSWER);
  assert.equal(known().locked, false);
});

test("PBTN-0012 files that were left out stop the press, and every window names them", async (t) => {
  const page = pageOf(t);
  const other = windowOf();
  for (const { connect, tell } of [page, other]) {
    connect(true);
    tell(toldAt(1, "live"));
  }
  void page.press();
  await page.answer(preparingAt(2, 10));
  const withheldPaths = Array.from({ length: 50 }, (_, index) => `${index}.ts`);
  const told = toldAt(3, "live", {
    preparation: preparation("ready", 10, {
      versionId: "v2",
      withheldPaths,
      withheldCount: 53,
    }),
  });
  for (const { tell } of [page, other]) tell(told);
  await settled();
  for (const { known } of [page, other])
    assert.deepEqual(known(), {
      state: {
        step: "failed",
        ...SITE,
        failure: { code: "", text: "", paths: withheldPaths, pathCount: 53 },
      },
      locked: false,
      refusal: null,
    });
  assert.deepEqual(page.asked, ["prepare"]);
});

test("a preparation that failed ends the press, and the state alone says why", async (t) => {
  const { connect, press, asked, known, tell, answer } = pageOf(t);
  connect(true);
  tell(toldAt(1, "live"));
  void press();
  const failure = { code: "not_saved", text: "It could not be saved." };
  await answer(
    toldAt(2, "live", { preparation: preparation("failed", 10, { failure }) }),
  );
  assert.deepEqual(known(), {
    state: {
      step: "failed",
      ...SITE,
      failure: { ...failure, paths: [], pathCount: 0 },
    },
    locked: false,
    refusal: null,
  });
  assert.deepEqual(asked, ["prepare"]);
});

test("PBTN-0014 a press on a locked button does nothing, and a refusal goes with the next press or the next publish", async (t) => {
  const { connect, press, connections, asked, known, tell, fail } = pageOf(t);
  await press();
  assert.equal(connections.length, 0);
  connect(true);
  await press();
  tell(toldAt(1, "building"));
  await press();
  assert.deepEqual(asked, []);

  tell(toldAt(2, "live"));
  void press();
  await press();
  assert.deepEqual(asked, ["prepare"]);
  const saidNo = new DataFault({ code: "no_version", kind: "said-no" });
  await fail(saidNo);
  assert.equal(known().refusal, saidNo);
  void press();
  assert.equal(known().refusal, null);
  await fail(saidNo);
  assert.equal(known().refusal, saidNo);

  // The same publish told once more leaves it, and another one takes it away.
  tell(toldAt(3, "live"));
  assert.equal(known().refusal, saidNo);
  tell(toldAt(4, "waiting", { last: publishOf("else", "waiting") }));
  assert.equal(known().refusal, null);
  assert.equal(asked.length, 2);
});
