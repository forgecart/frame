import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { sampleChats } from "@frame/data/chat/sample-chats.ts";
import type { SampleState } from "@frame/data/sample-data.ts";

import type { StreamAnswerLine } from "../type/stream/stream.types.ts";
import { createStreamChat } from "./stream-chat.service.ts";
import { createStreamStore } from "./stream.service.ts";

const HOME = { path: "/dashboard", liveVersion: null };

function wordsOf(line: StreamAnswerLine): string {
  if (line.kind === "text") return line.text;
  return line.status === "done" ? line.words.done : line.words.running;
}

/** A window with one page and a new conversation, in which a person asks for a larger title. */
function openWindow(t: TestContext, state: SampleState = "chat-by-hand") {
  const streamStore = createStreamStore();
  const stream = streamStore.getState;
  stream().arm("shop");
  stream().land({
    verdict: { kind: "append" },
    url: "/dashboard",
    facts: { hasPage: true, frame: "turn", family: null, host: null },
    scope: "shop",
    wroteLocation: true,
  });
  const steps: (() => void)[] = [];
  const told: string[] = [];
  const kept = new Map<string, string>();
  let ids = 0;
  const chat = createStreamChat(
    sampleChats(state, (run) => steps.push(run)),
    {
      stream: streamStore,
      storage: {
        getItem: (key) => kept.get(key) ?? null,
        setItem: (key, value) => void kept.set(key, value),
        removeItem: (key) => void kept.delete(key),
      },
      newId: () => `id-${String((ids += 1))}`,
      tell: (sentence) => void told.push(sentence),
    },
  );
  t.after(() => chat.end());
  const errand = chat.errand.getState;
  const session = chat.session.getState;
  errand().setInColumn(true);
  session().connect();

  /** Lets every call come to its answer. */
  async function settle(): Promise<void> {
    for (let round = 0; round < 8; round += 1)
      await new Promise<void>((over) => setTimeout(over, 1));
  }

  const turns = () =>
    stream().entries.flatMap(({ turn }) => (turn.kind === "page" ? [] : turn));

  return {
    errand,
    session,
    told,
    settle,
    send: (text: string) => session().send(text, HOME),
    async step(count = 1): Promise<void> {
      for (let each = 0; each < count; each += 1) {
        steps.shift()?.();
        await settle();
      }
    },
    /** What was said and answered, in the list of the opened pages. */
    turns,
    /** The lines of each answer there. */
    answers: () =>
      turns().flatMap((turn) =>
        turn.kind === "answer" ? [turn.lines.map(wordsOf)] : [],
      ),
  };
}

test("a message makes the conversation and its answer comes to its end", async (t) => {
  const { errand, session, send, settle, step, turns, answers } = openWindow(t);
  send("Make the title larger");
  assert.equal(errand().tab?.mark, "working");
  assert.equal(session().streaming, true);
  await settle();
  assert.equal(turns().length, 0);

  await step();
  assert.deepEqual(
    turns().map(({ kind }) => kind),
    ["said", "answer"],
  );
  await step(12);
  assert.deepEqual(answers(), [
    [
      "I will look at your home page first.",
      "Read the Home page",
      "Changed the Home page",
      "✓ The title of your home page is larger now.",
    ],
  ]);
  assert.equal(
    errand().confirmation?.words,
    "The title of your home page is larger now.",
  );
  assert.equal(session().streaming, false);
});

test("a stop leaves one answer with the words that were there", async (t) => {
  await t.test("in the middle of a text", async (t) => {
    const { errand, session, send, settle, step, answers } = openWindow(t);
    send("Make the title larger");
    await settle();
    await step(10);
    session().stop();
    await settle();
    const [lines, ...others] = answers();
    assert.equal(others.length, 0);
    assert.equal(lines.length, 5);
    assert.match(lines[3], /^✓ The title of your home page/);
    assert.equal(lines[4], "Stopped.");
    assert.equal(errand().tab?.mark, "stopped");
    assert.equal(session().streaming, false);
  });

  await t.test("without an answer to the stop it goes on", async (t) => {
    const { session, told, send, settle, step, answers } = openWindow(
      t,
      "chat-stop-lost",
    );
    send("Make the title larger");
    await settle();
    await step(10);
    session().stop();
    await settle();
    assert.deepEqual(told, ["Could not stop the reply — it is still running."]);
    assert.equal(session().streaming, true);
    await step();
    assert.equal(answers().length, 1);
    assert.match(answers()[0][3], /is larger now\.$/);
  });

  await t.test("before the engine has answered", async (t) => {
    const { errand, session, told, send, settle } = openWindow(t);
    send("Make the title larger");
    session().stop();
    await settle();
    assert.equal(session().thread.last?.state, "stopped");
    assert.equal(session().streaming, false);
    assert.equal(errand().tab?.mark, "stopped");
    assert.deepEqual(told, []);
  });
});

test("a message that had to wait is answered behind the first", async (t) => {
  const { errand, send, settle, step, turns } = openWindow(t);
  send("Make the title larger");
  await settle();
  await step(3);
  const before = turns();
  send("And the price");
  await settle();
  assert.deepEqual(turns(), before);

  await step(10);
  assert.equal(turns().length, 2);
  assert.match(errand().status, /The assistant is working on it\.$/);
  await step(13);
  assert.equal(errand().offered, true);
  errand().show();
  assert.deepEqual(
    turns().map((turn) => (turn.kind === "said" ? turn.text : turn.kind)),
    ["Make the title larger", "answer", "And the price", "answer"],
  );
});
