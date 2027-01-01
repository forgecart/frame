import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DataFault } from "../fault.ts";
import { sampleStateOf, type SampleState } from "../sample-data.ts";
import type { News, OutgoingMessage } from "./chats.ts";
import { CHAT_STATES, sampleChats } from "./sample-chats.ts";

const PATH = '{"path":"apps/storefront/src/app/page.tsx"}';

const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });
const notFound = new DataFault({ code: "chat.not_found", kind: "said-no" });
const refused = new DataFault({
  code: "sample.refused",
  kind: "said-no",
  text: "The server said no.",
});

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

function message(
  id: string,
  more: Partial<OutgoingMessage> = {},
): OutgoingMessage {
  return {
    id,
    threadId: "thread-1",
    text: `Text of ${id}`,
    pictures: [],
    origin: { path: "/", liveVersion: null },
    ...more,
  };
}

/** One piece of news in the words of this test. */
function wordsOf(news: News): string {
  switch (news.kind) {
    case "standing": {
      const { working, last, wait, waiting, earlier } = news;
      const waits = waiting.map(({ id, place }) => `${id} at ${place}`);
      return [
        `works ${working?.messageId ?? "none"}`,
        last && `${last.messageId} ${last.state} ${last.endCode}`,
        ...(waits.length > 0 ? [`${waits} waits for ${wait} ${earlier}`] : []),
      ]
        .filter(Boolean)
        .join(", ");
    }
    case "row": {
      const { kind, place, tool, text } = news.row;
      return `${place} ${tool ? `${kind} ${tool}` : kind} (${news.finishedPart}): ${text}`;
    }
    case "words": {
      const { part, start, text, whole } = news.words;
      return `part ${part} ${whole ? "whole" : `from ${start}`}: ${text}`;
    }
    default:
      return news.kind;
  }
}

/** The sample in one state, on a clock that the test moves. Its steps wait for the test, where it does not take the sample's own. */
function sampleOf(t: TestContext, state: SampleState, byItself = false) {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const steps: (() => void)[] = [];
  const chats = byItself
    ? sampleChats(state)
    : sampleChats(state, (run) => steps.push(run));
  return {
    chats,
    steps,
    /** Runs the step that was asked for. */
    step() {
      assert.equal(steps.length, 1);
      steps.shift()?.();
    },
    /** The answer of a call, which takes a moment of the clock. */
    answerOf<Answer>(call: Promise<Answer>): Promise<Answer> {
      t.mock.timers.tick(1);
      return call;
    },
    /** Follows a conversation, and gives what is told of it in words. `take` empties that. */
    async follow(threadId = "thread-1", place: number | null = null) {
      const own = new AbortController();
      const told: string[] = [];
      const news: News[] = [];
      const end = chats.follow(
        threadId,
        {
          place: () => place,
          news(each) {
            news.push(each);
            told.push(wordsOf(each));
          },
          standing: (how) => told.push(how),
        },
        own.signal,
      );
      // Whoever wants to know how it ended still hears it.
      end.catch(() => {});
      t.mock.timers.tick(1);
      await settled();
      return {
        news,
        take: () => told.splice(0),
        end,
        leave: () => own.abort(),
      };
    },
  };
}

const ANSWER = [
  "part 1 from 0: I will look ",
  "part 1 from 12: at your home",
  "part 1 from 24:  page first.",
  "2 text (1): I will look at your home page first.",
  `3 call read_file (2): ${PATH}`,
  "4 result read_file (0): ",
  `5 call edit_file (3): ${PATH}`,
  "6 result edit_file (0): ",
  "part 4 from 0: ✓ The title of ",
  "part 4 from 15: your home page ",
  "part 4 from 30: is larger now.",
  "7 text (4): ✓ The title of your home page is larger now.",
  "works none, one done null",
];

test("the sample answers a message in thirteen steps", async (t) => {
  const { chats, steps, step, answerOf, follow } = sampleOf(t, "signed-in");
  const page = await follow();
  assert.deepEqual(page.take(), ["following", "works none"]);

  const sent = await answerOf(chats.send(message("one")));
  assert.deepEqual(
    [sent.row.id, sent.row.place, sent.run.state, sent.run.messageId],
    ["one", 1, "working", "one"],
  );
  assert.deepEqual(page.take(), ["works one", "1 person (0): Text of one"]);
  for (const told of ANSWER) {
    step();
    assert.deepEqual(page.take(), [told]);
  }
  assert.equal(ANSWER.length, 13);
  assert.equal(steps.length, 0);

  // A call and its result belong together, and every row to its run.
  const rows = page.news.flatMap((news) =>
    news.kind === "row" ? [news.row] : [],
  );
  assert.ok(rows.every(({ runId }) => runId === sent.run.id));
  assert.equal(new Set(rows.map(({ id }) => id)).size, 7);
  assert.equal(rows[2].callId, rows[3].callId);
  assert.notEqual(rows[2].callId, rows[4].callId);

  // Sent again it arrives once.
  const again = await answerOf(chats.send(message("one")));
  assert.deepEqual([again.run.id, again.run.state], [sent.run.id, "done"]);
  assert.deepEqual(page.take(), []);

  // Without somebody who runs them, the steps come by the clock.
  const own = sampleOf(t, "signed-in", true);
  const other = await own.follow();
  await own.answerOf(own.chats.send(message("one")));
  other.take();
  t.mock.timers.tick(299);
  assert.deepEqual(other.take(), []);
  t.mock.timers.tick(1);
  assert.deepEqual(other.take(), ANSWER.slice(0, 1));
  for (let count = 0; count < 20; count += 1) t.mock.timers.tick(300);
  assert.deepEqual(other.take(), ANSWER.slice(1));
});

test("who comes in the middle of an answer hears the rows behind its place and the text from its first letter on", async (t) => {
  const { chats, step, answerOf, follow } = sampleOf(t, "signed-in");
  await answerOf(chats.send(message("one")));
  for (let count = 0; count < 10; count += 1) step();

  const text = "part 4 whole: ✓ The title of your home page ";
  const fresh = await follow();
  assert.deepEqual(fresh.take(), ["following", "works one", text]);
  const back = await follow("thread-1", 4);
  assert.deepEqual(back.take(), [
    "following",
    "works one",
    `5 call edit_file (3): ${PATH}`,
    "6 result edit_file (0): ",
    text,
  ]);

  fresh.leave();
  step();
  assert.deepEqual(back.take(), [ANSWER[10]]);
  assert.deepEqual(fresh.take(), []);
  await fresh.end;
});

test("in the sample a second message waits for the first, and a stop ends the work at once", async (t) => {
  const { chats, steps, step, answerOf, follow } = sampleOf(t, "signed-in");
  const page = await follow();
  await answerOf(chats.send(message("one")));
  for (let count = 0; count < 3; count += 1) step();
  page.take();
  const second = await answerOf(chats.send(message("two")));
  assert.deepEqual([second.row.place, second.run.state], [null, "waiting"]);
  assert.deepEqual(page.take(), ["works one, two at null waits for none 0"]);
  for (let count = 0; count < 9; count += 1) step();
  page.take();
  step();
  assert.deepEqual(page.take(), [
    "works two, one done null",
    "8 person (0): Text of two",
  ]);

  // A stop, and the one that waits begins in the same moment.
  step();
  step();
  await answerOf(chats.send(message("three")));
  page.take();
  const stopped = await answerOf(chats.stop(second.run.id));
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.endCode, "agent_run.stopped_by_person");
  assert.deepEqual(page.take(), [
    "works three, two stopped agent_run.stopped_by_person",
    "9 person (0): Text of three",
  ]);
  step();
  assert.deepEqual(page.take(), ["part 1 from 0: I will look "]);

  // One that waits is taken back.
  const fourth = await answerOf(chats.send(message("four")));
  page.take();
  assert.equal((await answerOf(chats.stop(fourth.run.id))).state, "stopped");
  assert.deepEqual(page.take(), [
    "works three, two stopped agent_run.stopped_by_person",
  ]);

  const other = sampleOf(t, "signed-in");
  const alone = await other.follow();
  const { run } = await other.answerOf(other.chats.send(message("one")));
  other.step();
  other.step();
  alone.take();
  await other.answerOf(other.chats.stop(run.id));
  const end = "works none, one stopped agent_run.stopped_by_person";
  assert.deepEqual(alone.take(), [end]);
  // The step that was asked for before the stop tells nothing, and asks for none.
  other.step();
  assert.equal(other.steps.length, 0);
  const again = await other.answerOf(other.chats.stop(run.id));
  assert.equal(again.state, "stopped");
  assert.deepEqual(alone.take(), []);
  assert.equal(steps.length, 1);
});

test("the sample keeps its conversations in the memory of the page", async (t) => {
  const { chats, steps, step, answerOf, follow } = sampleOf(t, "signed-in");
  const made = await answerOf(chats.create("new"));
  assert.deepEqual([made.title, made.state], ["", "open"]);
  const bytes = new Uint8Array([1, 2, 3]);
  const one = message("one", {
    threadId: "new",
    pictures: [{ kind: "image/png", bytes }],
  });
  const { row } = await answerOf(chats.send(one));
  await answerOf(chats.send(message("two", { threadId: "new" })));
  for (let count = 0; count < 4; count += 1) step();
  const again = await answerOf(chats.create("new"));
  assert.deepEqual([again.id, again.title], ["new", "Text of one"]);

  const { signal } = new AbortController();
  const idsOf = async (before: number | null, size: number) =>
    (await answerOf(chats.rows("new", { before, size }, signal))).map((each) =>
      each.kind === "person" ? each.id : each.place,
    );
  assert.deepEqual(await idsOf(null, 20), ["two", 2, "one"]);
  assert.deepEqual(await idsOf(null, 2), ["two", 2]);
  assert.deepEqual(await idsOf(2, 20), ["one"]);
  assert.deepEqual(await idsOf(1, 20), []);
  assert.deepEqual(
    row.pictures.map((each) => [each.kind, each.bytes]),
    [["image/png", 3]],
  );
  assert.deepEqual(await answerOf(chats.picture(row.pictures[0].id, signal)), {
    kind: "image/png",
    bytes,
  });

  // Deleted in the middle of the work: whoever hears it is told, and nobody knows it.
  const page = await follow("new");
  page.take();
  await answerOf(chats.remove("new"));
  await assert.rejects(page.end, notFound);
  step();
  assert.deepEqual(page.take(), []);
  assert.equal(steps.length, 0);
  await assert.rejects((await follow("new")).end, notFound);
  await assert.rejects(answerOf(chats.send(one)), notFound);
  await assert.rejects(answerOf(chats.remove("new")), notFound);

  // Those of the list are there without a row.
  for (const id of ["thread-1", "thread-2", "thread-3", "thread-4"]) {
    const listed = await follow(id, 0);
    assert.deepEqual(listed.take(), ["following", "works none"]);
    const [news] = listed.news;
    assert.ok(news.kind === "standing");
    assert.equal(news.thread.state, id === "thread-4" ? "archived" : "open");
  }
  const aside = message("one", { threadId: "thread-4" });
  await assert.rejects(answerOf(chats.send(aside)), refused);
  const listed = await follow("thread-1");
  await answerOf(chats.archive("thread-1"));
  const last = listed.news.at(-1);
  assert.ok(last?.kind === "standing");
  assert.equal(last.thread.state, "archived");
  const ask = { state: "archived", page: 1, size: 20 } as const;
  assert.equal((await answerOf(chats.list(ask, signal))).total, 2);
});

test("each state of the sample does what its name says", async (t) => {
  for (const state of CHAT_STATES)
    assert.equal(sampleStateOf("1", state), state);

  const page = new EventTarget();
  Object.defineProperty(globalThis, "window", {
    value: page,
    configurable: true,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  const event = () => page.dispatchEvent(new Event("frame-sample-next"));

  const byHand = sampleOf(t, "chat-by-hand", true);
  const answer = await byHand.follow();
  await byHand.answerOf(byHand.chats.send(message("one")));
  answer.take();
  t.mock.timers.tick(60_000);
  assert.deepEqual(answer.take(), []);
  for (const told of ANSWER) {
    event();
    assert.deepEqual(answer.take(), [told]);
  }
  event();
  assert.deepEqual(answer.take(), []);

  const fails = sampleOf(t, "chat-fails");
  const broken = await fails.follow();
  await fails.answerOf(fails.chats.send(message("one")));
  fails.step();
  fails.step();
  broken.take();
  fails.step();
  assert.deepEqual(broken.take(), ["works none, one failed agent_run.failed"]);
  assert.equal(fails.steps.length, 0);

  const refuses = sampleOf(t, "chat-refused", true);
  const silent = await refuses.follow();
  silent.take();
  let isAnswered = false;
  const sent = refuses.chats.send(message("one")).finally(() => {
    isAnswered = true;
  });
  sent.catch(() => {});
  t.mock.timers.tick(60_000);
  await settled();
  assert.equal(isAnswered, false);
  event();
  await assert.rejects(sent, refused);
  assert.deepEqual(silent.take(), []);

  const stopLost = sampleOf(t, "chat-stop-lost");
  const works = await stopLost.follow();
  const { run } = await stopLost.answerOf(stopLost.chats.send(message("one")));
  works.take();
  await assert.rejects(
    stopLost.answerOf(stopLost.chats.stop(run.id)),
    noAnswer,
  );
  stopLost.step();
  assert.deepEqual(works.take(), ANSWER.slice(0, 1));

  for (const state of ["chat-offline", "no-answer"] as const) {
    const { chats, answerOf, follow } = sampleOf(t, state);
    const away = await follow();
    assert.deepEqual(away.take(), ["waiting"]);
    away.leave();
    await away.end;
    const { signal } = new AbortController();
    for (const call of [
      () => chats.list({ state: "open", page: 1, size: 20 }, signal),
      () => chats.create("new"),
      () => chats.archive("thread-1"),
      () => chats.remove("thread-1"),
      () => chats.rows("thread-1", { before: null, size: 20 }, signal),
      () => chats.send(message("one")),
      () => chats.picture("picture-1", signal),
      () => chats.stop("run-1"),
    ])
      await assert.rejects(answerOf<unknown>(call()), noAnswer, state);
  }

  // Every other state of the cookie answers as `signed-in` does.
  for (const state of ["second-person", "signed-out", "refused"] as const) {
    const { chats, answerOf, follow, step } = sampleOf(t, state);
    const other = await follow();
    await answerOf(chats.send(message("one")));
    other.take();
    step();
    assert.deepEqual(other.take(), ANSWER.slice(0, 1), state);
  }
});
