import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DataFault } from "../fault.ts";
import type { Chats, FollowInto, News, Row, Thread } from "./chats.ts";
import { makeConversation } from "./conversation.ts";
import { sampleChats } from "./sample-chats.ts";
import { beginThread, type ThreadState } from "./thread.ts";

const AT = new Date("2027-01-01T10:00:00Z");

const THREAD: Thread = {
  id: "thread-1",
  title: "Make it blue",
  state: "open",
  byMemberId: null,
  at: AT,
};

const notFound = new DataFault({ code: "chat.not_found", kind: "said-no" });
const denied = new DataFault({ code: "identity.denied", kind: "said-no" });

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

function standing(lastPlace: number, id = "thread-1"): News {
  return {
    kind: "standing",
    lastPlace,
    thread: { ...THREAD, id },
    working: null,
    last: null,
    wait: "none",
    waiting: [],
    earlier: 0,
  };
}

function rowAt(place: number): News {
  const row: Row = {
    id: `row-${place}`,
    kind: "text",
    place,
    text: `Row ${place}`,
    cut: false,
    tool: null,
    callId: null,
    failed: false,
    stopped: false,
    takenBack: false,
    byMemberId: null,
    runId: null,
    runEnd: null,
    pictures: [],
    crash: null,
    at: AT,
  };
  return { kind: "row", lastPlace: place, row, finishedPart: 0 };
}

const placesOf = (thread: ThreadState) => thread.rows.map((row) => row.place);

/** The store over these calls, on a clock that the test moves, with what it tells. */
function storeOver(t: TestContext, chats: Pick<Chats, "follow">) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const heard: { news: News; before: ThreadState; after: ThreadState }[] = [];
  const gone: string[] = [];
  const store = makeConversation(chats, {
    heard(news, before, after) {
      // The store is as new as what it tells.
      assert.equal(store.getState().thread, after);
      heard.push({ news, before, after });
    },
    gone: (id) => gone.push(id),
  });
  return { now: store.getState, heard, gone };
}

/** The store over connections whose news the test tells by hand, the oldest first. */
function pageOf(t: TestContext) {
  const connections: {
    readonly id: string;
    readonly into: FollowInto;
    readonly signal: AbortSignal;
    fail(fault: unknown): Promise<void>;
  }[] = [];
  const page = storeOver(t, {
    follow(id, into, signal) {
      const { promise, reject } = Promise.withResolvers<void>();
      connections.push({
        id,
        into,
        signal,
        fail(fault) {
          reject(fault);
          return settled();
        },
      });
      return promise;
    },
  });
  return { ...page, connections };
}

test("an open conversation is heard from now on, and what was said before is not read", (t) => {
  const { now, connections, heard } = pageOf(t);
  assert.equal(now().connection, "none");
  now().open("thread-1");
  assert.deepEqual(
    connections.map(({ id }) => id),
    ["thread-1"],
  );
  assert.equal(now().connection, "waiting");
  const [{ into }] = connections;
  assert.equal(into.place(), null);

  into.standing("following");
  into.news(standing(120));
  assert.equal(now().connection, "following");
  assert.equal(into.place(), 120);
  assert.equal(now().thread.isRead, true);
  assert.deepEqual(now().thread.rows, []);
  assert.deepEqual(now().thread.thread, THREAD);

  into.news(rowAt(121));
  assert.deepEqual(placesOf(now().thread), [121]);
  assert.equal(into.place(), 121);

  // A sign changes nothing, and it is told all the same.
  const { thread } = now();
  into.news({ kind: "sign", lastPlace: 121 });
  assert.equal(now().thread, thread);
  assert.deepEqual(
    heard.map(({ news }) => news.kind),
    ["standing", "row", "sign"],
  );
  assert.deepEqual(heard[0].before, beginThread("thread-1"));
  assert.equal(heard[1].before, heard[0].after);
  assert.equal(connections.length, 1);
});

test("CPNL-0041 a break of less than three seconds is said to nobody, and the rows stay", (t) => {
  const { now, connections } = pageOf(t);
  const { timers } = t.mock;
  now().open("thread-1");
  const [{ into, signal }] = connections;
  into.standing("following");
  into.news(standing(120));
  into.news(rowAt(121));
  const { thread } = now();

  into.standing("waiting");
  timers.tick(2_000);
  into.standing("waiting");
  timers.tick(999);
  assert.equal(now().connection, "waiting");
  timers.tick(1);
  assert.equal(now().connection, "lost");
  into.standing("waiting");
  assert.equal(now().connection, "lost");
  assert.equal(now().thread, thread);
  into.standing("following");
  assert.equal(now().connection, "following");

  // A break that was over in time does not shorten the next one.
  into.standing("waiting");
  timers.tick(2_000);
  into.standing("following");
  into.standing("waiting");
  timers.tick(2_999);
  assert.equal(now().connection, "waiting");
  timers.tick(1);
  assert.equal(now().connection, "lost");

  now().retry();
  assert.equal(signal.aborted, true);
  assert.equal(connections.length, 2);
  assert.equal(connections[1].id, "thread-1");
  assert.equal(connections[1].into.place(), 121);
  assert.equal(now().connection, "waiting");
  assert.equal(now().thread, thread);
  timers.tick(3_000);
  assert.equal(now().connection, "lost");

  connections[1].into.standing("following");
  connections[1].into.standing("waiting");
  now().end();
  assert.equal(connections[1].signal.aborted, true);
  timers.tick(3_000);
  assert.equal(now().connection, "none");
  assert.equal(now().thread, thread);
});

test("CPNL-0043 news of a conversation that was left are dropped", async (t) => {
  const { now, connections, heard, gone } = pageOf(t);
  now().open("thread-1");
  now().open("thread-2");
  const [left, open] = connections;
  assert.equal(left.signal.aborted, true);
  assert.equal(open.signal.aborted, false);
  open.into.news(standing(7, "thread-2"));
  heard.length = 0;

  const before = now();
  left.into.standing("following");
  left.into.news(standing(120));
  left.into.news(rowAt(121));
  assert.equal(left.into.place(), null);
  await left.fail(notFound);
  assert.equal(now(), before);
  assert.deepEqual([heard, gone], [[], []]);
  assert.equal(open.into.place(), 7);

  now().open(null);
  assert.equal(open.signal.aborted, true);
  assert.equal(now().connection, "none");
  assert.deepEqual(now().thread, beginThread(null));
  const empty = now();
  now().retry();
  t.mock.timers.tick(3_000);
  assert.equal(now(), empty);
  assert.equal(connections.length, 2);
});

test("a conversation that was just made misses nothing that was said before the connection stood", async (t) => {
  const byHand = pageOf(t);
  byHand.now().began("thread-1");
  assert.equal(byHand.connections[0].into.place(), 0);
  assert.equal(byHand.now().thread.isRead, true);
  assert.equal(byHand.now().thread.hasOlder, false);
  t.mock.timers.reset();

  const steps: (() => void)[] = [];
  const chats = sampleChats("signed-in", (run) => steps.push(run));
  const { now, heard } = storeOver(t, chats);
  /** The answer of a call, which takes a moment of the clock. */
  const answerOf = <Answer>(call: Promise<Answer>) => {
    t.mock.timers.tick(1);
    return call;
  };
  await answerOf(chats.create("new"));
  await answerOf(
    chats.send({
      id: "message-1",
      threadId: "new",
      text: "Make the title larger",
      pictures: [],
      origin: { path: null, liveVersion: null },
    }),
  );
  steps.shift()?.();
  steps.shift()?.();
  now().began("new");
  assert.equal(heard.length, 0);
  // The connection stands late, and nothing is missing all the same.
  t.mock.timers.tick(3_000);
  await settled();

  assert.equal(now().connection, "following");
  assert.deepEqual(
    heard.map(({ news }) => news.kind),
    ["standing", "row", "words"],
  );
  assert.deepEqual(
    now().thread.rows.map(({ id, place }) => [id, place]),
    [["message-1", 1]],
  );
  assert.equal(now().thread.writing[0].text, "I will look at your home");
  steps.shift()?.();
  assert.equal(
    now().thread.writing[0].text,
    "I will look at your home page first.",
  );
  now().end();
});

test("a conversation that was deleted elsewhere becomes an empty one, and another fault leaves the rows", async (t) => {
  const { now, connections, gone } = pageOf(t);
  now().open("thread-1");
  connections[0].into.standing("following");
  connections[0].into.news(standing(120));
  connections[0].into.news(rowAt(121));
  await connections[0].fail(denied);
  assert.equal(now().fault, denied);
  assert.equal(now().connection, "none");
  assert.deepEqual(placesOf(now().thread), [121]);

  now().retry();
  assert.equal(now().fault, null);
  assert.equal(now().connection, "waiting");
  assert.equal(connections[1].into.place(), 121);
  // No timer is left behind a fault.
  await connections[1].fail(new TypeError("Not a fault of the data"));
  t.mock.timers.tick(3_000);
  assert.equal(now().connection, "none");
  assert.ok(now().fault instanceof DataFault);
  assert.equal(now().fault?.kind, "no-answer");
  assert.deepEqual(gone, []);

  now().retry();
  await connections[2].fail(notFound);
  assert.deepEqual(now().thread, beginThread(null));
  assert.equal(now().connection, "none");
  assert.equal(now().fault, null);
  assert.deepEqual(gone, ["thread-1"]);
  assert.equal(connections.length, 3);

  now().open("thread-2");
  await connections[3].fail(denied);
  now().open("thread-3");
  assert.equal(now().fault, null);
  now().end();
});
