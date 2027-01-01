import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Chats, FollowInto } from "@frame/data/chat/chats.ts";
import { sampleChats } from "@frame/data/chat/sample-chats.ts";
import { DataFault } from "@frame/data/fault.ts";
import type { SampleState } from "@frame/data/sample-data.ts";

import type { ChatLiveChange } from "../type/chat-live.types.ts";
import { createGlobalChatSession } from "./global-chat-session.service.ts";
import { createStreamChat } from "./stream-chat.service.ts";
import { createStreamStore } from "./stream.service.ts";

const KEY = "__FORGECART_GLOBAL_CHAT_SESSION__";
const LARGER = "Make the title larger";
const HOME = { path: "/dashboard", liveVersion: null };

/** One change in the words of this test. */
function wordsOf(change: ChatLiveChange): string {
  switch (change.kind) {
    case "said":
      return `said ${change.origin}: ${change.line.text}`;
    case "answered":
      return change.line.kind === "text"
        ? `${change.line.entryId}${change.line.isGrowing ? " grows" : ""}: ${change.line.text}`
        : `runs ${change.line.toolId}`;
    case "resolved":
      return `resolved ${change.toolId}`;
    case "withdrawn":
      return "withdrawn";
    case "ended":
      return `ended ${change.ending}`;
  }
}

/** The made-up engine in one state, and a browser that keeps what its pages store. */
function openBrowser(t: TestContext, state: SampleState) {
  const steps: (() => void)[] = [];
  const chats = sampleChats(state, (run) => steps.push(run));
  const kept = new Map<string, string>();
  const told: string[] = [];
  let ids = 0;

  /** Lets every call come to its answer. */
  async function settle(): Promise<void> {
    for (let round = 0; round < 8; round += 1)
      await new Promise<void>((over) => setTimeout(over, 1));
  }

  const given = {
    storage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    },
    newId: () => `id-${String((ids += 1))}`,
    tell: (sentence: string) => void told.push(sentence),
  };

  return {
    chats,
    kept,
    told,
    given,
    settle,
    async step(count = 1): Promise<void> {
      for (let each = 0; each < count; each += 1) {
        steps.shift()?.();
        await settle();
      }
    },
    /** A page is loaded. `take` gives what its session said since it was asked last. */
    load(asked: Chats = chats) {
      const said: string[] = [];
      const store = createGlobalChatSession(asked, {
        ...given,
        hears: (changes) => void said.push(...changes.map(wordsOf)),
      });
      t.after(() => store.getState().end());
      return { session: store.getState, take: () => said.splice(0) };
    },
  };
}

test("CPNL-0326 a message that is refused leaves nothing but its words and the reason", async (t) => {
  await t.test("the errand and its line are gone", async (t) => {
    const { chats, given, told, settle, step } = openBrowser(t, "chat-refused");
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
    const chat = createStreamChat(chats, { ...given, stream: streamStore });
    t.after(() => chat.end());
    const session = chat.session.getState;
    const errand = chat.errand.getState;

    session().connect();
    session().send(LARGER, HOME);
    assert.equal(errand().tab?.mark, "working");
    await settle();
    await step();
    assert.equal(errand().tab, null);
    assert.equal(errand().offered, false);
    assert.ok(stream().entries.every(({ kind }) => kind === "page"));
    assert.equal(session().streaming, false);
    assert.equal(session().returned, LARGER);
    assert.deepEqual(told, ["The server said no."]);

    // The second goes while the first is on its way, and nothing of an answer is offered in between.
    session().send("And the price", HOME);
    session().send("And the picture", HOME);
    await settle();
    await step();
    assert.equal(errand().offered, false);
    await step();
    const all = `${LARGER}\n\nAnd the price\n\nAnd the picture`;
    assert.equal(session().returned, all);
    assert.equal(session().takeReturned(), all);
    assert.equal(session().returned, null);
  });

  await t.test("a session that ended gives all of them back", async (t) => {
    const { chats, told, load, settle } = openBrowser(t, "chat-by-hand");
    const over = new DataFault({ code: "unauthenticated", kind: "refused" });
    const { session, take } = load({
      ...chats,
      send: () => Promise.reject(over),
    });
    session().connect();
    session().send("First", HOME);
    session().send("Second", HOME);
    await settle();
    assert.equal(session().returned, "First\n\nSecond");
    assert.deepEqual(take(), ["said typed: First", "withdrawn"]);
    assert.deepEqual(told, []);
  });

  await t.test("without an answer it stays unsent", async (t) => {
    const { load } = openBrowser(t, "chat-offline");
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { session } = load();
    session().connect();
    session().send(LARGER, HOME);
    assert.equal(session().offline, false);
    assert.equal(session().streaming, true);
    t.mock.timers.tick(3_000);
    assert.equal(session().offline, true);
    assert.equal(session().connection, "lost");
    assert.equal(session().streaming, false);
    assert.equal(session().ready, false);
    assert.deepEqual(
      session().unsent.map(({ text }) => text),
      [LARGER],
    );
  });
});

test("a page that is loaded anew hears the answer from there on", async (t) => {
  const { kept, load, settle, step } = openBrowser(t, "chat-by-hand");
  const first = load();
  first.session().connect();
  assert.equal(first.session().ready, true);
  first.session().send(LARGER, HOME);
  await settle();
  assert.equal(kept.get(KEY), first.session().thread.id);
  await step(6);
  assert.equal(first.take().at(-1), "resolved call-2");
  first.session().end();

  const { session, take } = load();
  assert.equal(session().ready, false);
  session().connect();
  await settle();
  assert.equal(session().ready, true);
  assert.equal(session().streaming, true);
  assert.deepEqual(take(), []);
  await step(7);
  assert.deepEqual(take(), [
    "runs call-3",
    "resolved call-3",
    "run-1.4 grows: ✓ The title of ",
    "run-1.4 grows: ✓ The title of your home page ",
    "run-1.4 grows: ✓ The title of your home page is larger now.",
    "run-1.4: ✓ The title of your home page is larger now.",
    "ended complete",
  ]);
  assert.equal(session().streaming, false);
});

test("without a conversation of before nothing is asked, and without anybody to ask none can be sent", (t) => {
  const { kept, load, given } = openBrowser(t, "chat-by-hand");
  const calls: PropertyKey[] = [];
  const nobody = new Proxy({} as Chats, {
    get(_, name) {
      calls.push(name);
      return () => new Promise(() => {});
    },
  });
  const { session } = load(nobody);
  assert.equal(session().ready, false);
  session().connect();
  assert.equal(session().ready, true);
  assert.deepEqual(calls, []);

  kept.set(KEY, "thread-of-before");
  const without = createGlobalChatSession(null, { ...given, hears() {} });
  without.getState().connect();
  without.getState().send(LARGER, HOME);
  assert.equal(without.getState().ready, false);
  assert.equal(without.getState().streaming, false);
});

test("a conversation that was deleted elsewhere is left", async (t) => {
  const { chats, kept, load, settle, step } = openBrowser(t, "chat-by-hand");
  const { session, take } = load();
  session().connect();
  session().send(LARGER, HOME);
  await settle();
  await step(1);
  take();

  await Promise.all([chats.remove(kept.get(KEY) ?? ""), settle()]);
  assert.equal(kept.has(KEY), false);
  assert.deepEqual(take(), ["ended left"]);
  assert.equal(session().streaming, false);
  assert.equal(session().ready, true);
});

test("an answer that ended while the connection was away is heard to its end", async (t) => {
  const { chats, load, settle, step } = openBrowser(t, "chat-by-hand");
  /** Takes the connection away, and gives what brings it back. */
  let cut = (): (() => void) => () => {};
  const { session, take } = load({
    ...chats,
    follow(id, into: FollowInto, signal) {
      let line = new AbortController();
      const open = () =>
        void chats.follow(id, into, AbortSignal.any([signal, line.signal]));
      cut = () => {
        line.abort();
        into.standing("waiting");
        line = new AbortController();
        return open;
      };
      open();
      return new Promise(() => {});
    },
  });
  session().connect();
  session().send(LARGER, HOME);
  await settle();
  await step(10);
  take();

  const comeBack = cut();
  await step(3);
  assert.equal(session().streaming, true);
  comeBack();
  await settle();
  assert.deepEqual(take(), [
    "run-1.4: ✓ The title of your home page is larger now.",
    "ended complete",
  ]);
  assert.equal(session().streaming, false);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  cut();
  t.mock.timers.tick(3_000);
  t.mock.timers.reset();
  assert.equal(session().offline, true);
  session().connect();
  await settle();
  assert.equal(session().offline, false);
  assert.equal(session().ready, true);
});
