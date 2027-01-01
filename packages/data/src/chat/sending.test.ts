import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DataFault } from "../fault.ts";
import type { Chats, OutgoingMessage, Row, Run, Thread } from "./chats.ts";
import { makeSending } from "./sending.ts";

const HOUR = 3_600_000;

const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });
const refused = new DataFault({ code: "unauthenticated", kind: "refused" });
const saidNo = new DataFault({ code: "sample.refused", kind: "said-no" });

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

const messageOf = (id: string, threadId = "t"): OutgoingMessage => ({
  id,
  threadId,
  text: `Words of ${id}`,
  pictures: [],
  origin: { path: null, liveVersion: null },
});

const [a, b, c] = ["a", "b", "c"].map((id) => messageOf(id));

const threadOf = (id: string): Thread => ({
  id,
  title: "",
  state: "open",
  byMemberId: null,
  at: new Date(0),
});

/** The work on a message: its id is the message's with `run-` before it. */
const runOf = (messageId: string): Run => ({
  id: `run-${messageId}`,
  attempt: 1,
  messageId,
  state: "waiting",
  endCode: null,
  endAt: null,
});

const rowOf = ({ id, text }: OutgoingMessage): Row => ({
  id,
  kind: "person",
  place: null,
  text,
  cut: false,
  tool: null,
  callId: null,
  failed: false,
  stopped: false,
  takenBack: false,
  byMemberId: null,
  runId: `run-${id}`,
  runEnd: null,
  pictures: [],
  crash: null,
  at: new Date(0),
});

/** The store over an engine that the test answers by hand, with a clock that the test moves. */
function pageOf(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  /** What happened, in its order: the calls, and what the store told. */
  const log: string[] = [];
  /** At which second each call was made. */
  const seconds: number[] = [];
  /** The calls without an answer, the oldest first. */
  const waiting: { answer(): void; fail(fault: Error): void }[] = [];
  const told: [OutgoingMessage, DataFault][] = [];

  function call<T>(name: string, answer: T): Promise<T> {
    log.push(name);
    seconds.push(Date.now() / 1_000);
    const { promise, resolve, reject } = Promise.withResolvers<T>();
    waiting.push({ answer: () => resolve(answer), fail: reject });
    return promise;
  }

  const chats: Pick<Chats, "create" | "send" | "stop"> = {
    create: (id) => call(`create ${id}`, threadOf(id)),
    send: (message) =>
      call(`send ${message.id}`, {
        row: rowOf(message),
        run: runOf(message.id),
      }),
    stop: (runId) => call(`stop ${runId}`, runOf(runId.slice(4))),
  };
  const { getState: now, subscribe } = makeSending(chats, {
    made: (threadId) => log.push(`made ${threadId}`),
    refused(message, fault) {
      log.push(`refused ${message.id}`);
      told.push([message, fault]);
    },
  });
  return {
    log,
    seconds,
    told,
    now,
    subscribe,
    unsent: () => now().unsent.map((each) => each.id),
    /** Answers the oldest call that waits, or the one at `index` among them. */
    async answer(index = 0) {
      waiting.splice(index, 1)[0].answer();
      await settled();
    },
    /** Fails the oldest call that waits, or the one at `index` among them. */
    async fail(fault: Error = noAnswer, index = 0) {
      waiting.splice(index, 1)[0].fail(fault);
      await settled();
    },
    async wait(ms: number) {
      t.mock.timers.tick(ms);
      await settled();
    },
  };
}

test("CPNL-0021 two messages go one after the other, and the first makes the conversation", async (t) => {
  const { log, now, unsent, answer } = pageOf(t);
  now().press(a, true);
  now().press(b, false);
  assert.deepEqual(log, ["create t"]);
  await answer();
  assert.deepEqual(log, ["create t", "made t", "send a"]);
  assert.deepEqual(unsent(), ["a", "b"]);
  await answer();
  assert.deepEqual(log, ["create t", "made t", "send a", "send b"]);
  assert.deepEqual(unsent(), ["b"]);
  await answer();
  assert.deepEqual(now().unsent, []);
  assert.equal(log.length, 4);
});

test("CPNL-0022 a message without an answer goes again under its own id after 1, 2, 4, 8, 16 and then every 30 seconds", async (t) => {
  const { log, seconds, now, unsent, answer, fail, wait } = pageOf(t);
  now().press(a, true);
  await answer();
  await fail();
  await wait(1_000);
  await fail(new Error("What is no fault of the data is no answer either."));
  await wait(1_999);
  assert.equal(now().lost, false);
  await wait(1);
  assert.equal(now().lost, true);
  for (const pause of [4, 8, 16, 30, 30]) {
    await fail();
    await wait(pause * 1_000 - 1);
    const calls = log.length;
    await wait(1);
    assert.equal(log.length, calls + 1);
    assert.deepEqual(unsent(), ["a"]);
  }
  assert.deepEqual(log, [
    "create t",
    "made t",
    ...Array<string>(8).fill("send a"),
  ]);
  // The first one is the call that made the conversation.
  assert.deepEqual(seconds, [0, 0, 1, 3, 7, 15, 31, 61, 91]);

  await fail();
  now().retry();
  assert.equal(seconds.at(-1), 91);
  assert.equal(log.length, 11);
  assert.equal(now().lost, true);
  await answer();
  assert.equal(now().lost, false);
  assert.deepEqual(now().unsent, []);
  await wait(HOUR);
  assert.equal(log.length, 11);
});

test("a conversation that cannot be made goes again as well, and the next message begins to count anew", async (t) => {
  const { log, seconds, now, answer, fail, wait } = pageOf(t);
  now().press(a, true);
  now().press(b, false);
  await fail();
  await wait(1_000);
  await fail();
  await wait(2_000);
  assert.equal(now().lost, true);
  await answer();
  await answer();
  assert.equal(now().lost, false);
  await fail();
  await wait(1_000);
  assert.deepEqual(log, [
    "create t",
    "create t",
    "create t",
    "made t",
    "send a",
    "send b",
    "send b",
  ]);
  assert.deepEqual(seconds, [0, 1, 3, 3, 3, 4]);
});

test("a call that hangs says after 3 seconds that nobody is there, and each message has its own 3 seconds", async (t) => {
  const { now, unsent, answer, wait } = pageOf(t);
  now().press(a, false);
  now().press(b, false);
  await wait(2_999);
  assert.equal(now().lost, false);
  await answer();
  await wait(2_999);
  assert.equal(now().lost, false);
  await wait(1);
  assert.equal(now().lost, true);

  // Taken away with its answer missing: the next one waits behind it from now on.
  now().press(c, false);
  now().takeAway("b");
  assert.deepEqual(unsent(), ["c"]);
  assert.equal(now().lost, false);
  await wait(3_000);
  assert.equal(now().lost, true);
  await answer();
  assert.equal(now().lost, false);
  await wait(2_999);
  assert.equal(now().lost, false);
  now().takeAway("c");
  await wait(HOUR);
  assert.equal(now().lost, false);
});

test("a message that is tried again while its call hangs takes the first answer, and a late one changes nothing", async (t) => {
  const { log, now, unsent, answer, fail, wait } = pageOf(t);
  now().press(a, false);
  now().press(b, false);
  now().retry();
  assert.deepEqual(log, ["send a", "send a"]);
  // The older call fails: the newer one is still on its way.
  await fail();
  await wait(HOUR);
  assert.equal(log.length, 2);
  now().retry();
  await answer();
  assert.deepEqual(log, ["send a", "send a", "send a", "send b"]);
  await fail(saidNo);
  assert.deepEqual(unsent(), ["b"]);
  await answer();
  assert.deepEqual(unsent(), []);
  now().retry();
  await wait(HOUR);
  assert.equal(log.length, 4);

  // The same where the conversation is still to be made.
  now().press(messageOf("d", "u"), true);
  now().retry();
  await answer();
  await answer();
  assert.deepEqual(log.slice(4), ["create u", "create u", "made u", "send d"]);
});

test("CPNL-0023 a message that the conversation shows is not sent again", async (t) => {
  const { log, now, unsent, answer, fail, wait } = pageOf(t);
  now().press(a, false);
  now().press(b, false);
  await fail();
  now().arrived("a");
  assert.deepEqual(unsent(), ["b"]);
  assert.deepEqual(log, ["send a", "send b"]);
  await answer();
  await wait(HOUR);
  assert.deepEqual(log, ["send a", "send b"]);

  // While the call is still on its way, and its answer comes late.
  now().press(a, false);
  now().press(b, false);
  now().arrived("a");
  assert.deepEqual(unsent(), ["b"]);
  await fail(saidNo);
  await wait(HOUR);
  assert.deepEqual(unsent(), ["b"]);
  assert.deepEqual(log.slice(2), ["send a", "send b"]);
});

test("a row that is none of the unsent messages changes nothing", (t) => {
  const { now, subscribe } = pageOf(t);
  now().press(a, false);
  const before = now();
  subscribe(() => assert.fail("The store has changed."));
  now().arrived("other");
  now().takeAway("other");
  assert.equal(now(), before);
});

test("CPNL-0024 a message that is refused comes back with the reason, and after the end of the session nothing goes by itself", async (t) => {
  const { log, told, now, unsent, answer, fail, wait } = pageOf(t);
  now().press(a, false);
  now().press(b, false);
  await fail(saidNo);
  assert.deepEqual(told, [[a, saidNo]]);
  assert.deepEqual(log, ["send a", "refused a", "send b"]);
  assert.deepEqual(unsent(), ["b"]);
  await answer();
  assert.equal(told.length, 1);

  told.length = 0;
  log.length = 0;
  for (const each of [a, b, c]) now().press(each, false);
  await fail(refused);
  assert.deepEqual(told, [
    [a, refused],
    [b, refused],
    [c, refused],
  ]);
  assert.deepEqual(now().unsent, []);
  await wait(HOUR);
  assert.deepEqual(log, ["send a", "refused a", "refused b", "refused c"]);
  assert.equal(now().lost, false);
});

test("a conversation that the engine does not make gives its message back, and the next one makes it", async (t) => {
  const { log, told, now, answer, fail } = pageOf(t);
  now().press(a, true);
  now().press(b, false);
  await fail(saidNo);
  assert.deepEqual(told, [[a, saidNo]]);
  await answer();
  assert.deepEqual(log, [
    "create t",
    "refused a",
    "create t",
    "made t",
    "send b",
  ]);
});

test("CPNL-0033 a message that was taken away is not sent, or its work is stopped", async (t) => {
  const { log, told, now, unsent, answer, fail, wait } = pageOf(t);
  now().press(a, false);
  now().press(b, false);
  now().takeAway("b");
  assert.deepEqual(unsent(), ["a"]);
  await answer();
  await wait(HOUR);
  assert.deepEqual(log, ["send a"]);

  log.length = 0;
  now().press(a, false);
  now().takeAway("a");
  assert.deepEqual(now().unsent, []);
  now().press(b, false);
  await fail();
  // The conversation may show it meanwhile: its work is still to be stopped.
  now().arrived("a");
  await wait(1_000);
  await fail();
  await wait(2_000);
  assert.deepEqual(log, ["send a", "send a", "send a"]);
  await answer();
  assert.deepEqual(log.slice(3), ["stop run-a", "send b"]);
  // That the work could not be stopped is told to nobody.
  await fail(saidNo);
  await answer();
  await wait(HOUR);
  assert.equal(log.length, 5);

  // The engine refuses it: nobody is told, and the next one goes.
  log.length = 0;
  now().press(a, false);
  now().press(b, false);
  now().takeAway("a");
  await fail(saidNo);
  assert.deepEqual(log, ["send a", "send b"]);
  assert.deepEqual(unsent(), ["b"]);
  // Where the session has ended, only those behind it come back.
  now().takeAway("b");
  now().press(c, false);
  await fail(refused);
  assert.deepEqual(told, [[c, refused]]);
});

test("a first message that is taken away before it left is never sent, and the next one makes the conversation", async (t) => {
  const { log, now, unsent, answer, fail, wait } = pageOf(t);
  now().press(a, true);
  await fail();
  now().takeAway("a");
  await wait(HOUR);
  assert.deepEqual(log, ["create t"]);

  now().press(a, true);
  now().takeAway("a");
  now().press(b, false);
  assert.deepEqual(unsent(), ["b"]);
  // The older of the two calls is answered: the conversation is there.
  await answer();
  assert.deepEqual(log.slice(1), ["create t", "create t", "made t", "send b"]);
  await answer();
  await answer();
  await wait(HOUR);
  assert.deepEqual(unsent(), []);
  assert.equal(log.length, 5);
});

test("after the end nothing is sent and nobody is told", async (t) => {
  const inPause = pageOf(t);
  inPause.now().press(a, true);
  await inPause.answer();
  await inPause.fail();
  inPause.now().end();
  const last = inPause.now();
  await inPause.wait(HOUR);
  inPause.now().press(b, true);
  inPause.now().retry();
  inPause.now().arrived("a");
  inPause.now().takeAway("a");
  await inPause.wait(HOUR);
  assert.equal(inPause.now(), last);
  assert.deepEqual(inPause.log, ["create t", "made t", "send a"]);

  const settle = ["answer", "refused", "said-no", "no-answer"] as const;
  for (const how of settle)
    for (const isFirst of [true, false]) {
      t.mock.timers.reset();
      const page = pageOf(t);
      page.now().press(a, isFirst);
      page.now().press(b, false);
      if (!isFirst) page.now().takeAway("a");
      page.now().end();
      const before = page.now();
      if (how === "answer") await page.answer();
      else await page.fail(new DataFault({ code: "sample", kind: how }));
      await page.wait(HOUR);
      assert.equal(page.now(), before);
      assert.deepEqual(page.log, [isFirst ? "create t" : "send a"]);
    }
});
