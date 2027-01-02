import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Chats, FollowInto, Row } from "@frame/data/chat/chats.ts";
import { MONTH_USED_UP, monthUsedUp } from "@frame/data/chat/end-words.ts";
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

test("a message is taken back once, and one that could not be taken back waits on", async (t) => {
  await t.test("the engine is asked once, and never begins it", async (t) => {
    const { chats, told, load, settle, step } = openBrowser(t, "chat-by-hand");
    const stopped: string[] = [];
    const { session, take } = load({
      ...chats,
      stop(runId) {
        stopped.push(runId);
        return chats.stop(runId);
      },
    });
    session().connect();
    session().send(LARGER, HOME);
    await settle();
    session().send("And the button", HOME);
    await settle();
    const [waiting] = session().thread.waiting;
    assert.equal(waiting?.text, "And the button");
    const { id, runId } = waiting;
    assert.ok(runId);
    assert.equal(session().wasTakenBack(id), false);

    session().takeBack(runId);
    session().takeBack(runId);
    assert.deepEqual([...session().takingBack], [runId]);
    await settle();
    assert.deepEqual(stopped, [runId]);
    assert.equal(session().takingBack.size, 0);
    assert.equal(session().thread.waiting.length, 0);
    assert.equal(session().wasTakenBack(id), true);
    await step(13);
    const said = take();
    assert.deepEqual(
      said.filter((each) => each.startsWith("said")),
      [`said typed: ${LARGER}`],
    );
    assert.equal(said.at(-1), "ended complete");
    assert.deepEqual(told, []);
  });

  await t.test("without an answer it waits on", async (t) => {
    const { told, load, settle } = openBrowser(t, "chat-stop-lost");
    const { session } = load();
    session().connect();
    session().send(LARGER, HOME);
    await settle();
    session().send("And the button", HOME);
    await settle();
    const [waiting] = session().thread.waiting;
    session().takeBack(waiting?.runId ?? "");
    assert.equal(session().takingBack.size, 1);
    await settle();
    assert.deepEqual(told, ["Check your connection, then try again."]);
    assert.equal(session().takingBack.size, 0);
    assert.deepEqual(session().thread.waiting, [waiting]);
    assert.equal(session().wasTakenBack(waiting?.id ?? ""), false);
  });

  for (const begins of [false, true])
    await t.test(
      begins
        ? "one that began before the engine could take it back stays said"
        : "one that was said already is said no more",
      async (t) => {
        const { chats, load, settle } = openBrowser(t, "chat-by-hand");
        /** Tells that the first message waits for the workspace, and gives what ends that. */
        let goOn = () => {};
        const { session, take } = load({
          ...chats,
          stop: () => new Promise(() => {}),
          follow: (id, into, signal) =>
            chats.follow(
              id,
              {
                ...into,
                news(news) {
                  if (news.kind !== "standing" || news.working === null) return;
                  const { working } = news;
                  const row: Row = {
                    id: working.messageId ?? "",
                    kind: "person",
                    place: null,
                    text: LARGER,
                    cut: false,
                    tool: null,
                    callId: null,
                    failed: false,
                    stopped: false,
                    takenBack: false,
                    byMemberId: null,
                    runId: working.id,
                    runEnd: null,
                    pictures: [],
                    crash: null,
                    at: new Date(),
                  };
                  into.news({
                    ...news,
                    lastPlace: 0,
                    working: null,
                    wait: "workspace",
                    waiting: [row],
                  });
                  goOn = () =>
                    into.news({
                      ...news,
                      lastPlace: 0,
                      working: begins ? working : null,
                    });
                },
              },
              signal,
            ),
        });
        session().connect();
        session().send(LARGER, HOME);
        await settle();
        const [waiting] = session().thread.waiting;
        session().takeBack(waiting?.runId ?? "");
        assert.deepEqual(take(), [`said typed: ${LARGER}`]);
        assert.equal(session().takingBack.size, 1);
        goOn();
        assert.deepEqual(take(), begins ? [] : ["withdrawn"]);
        assert.equal(session().takingBack.size, 0);
        assert.equal(session().wasTakenBack(waiting?.id ?? ""), !begins);
      },
    );
});

test("a message that nobody answered is taken away, and the connection stays lost until it is tried again", (t) => {
  const { load } = openBrowser(t, "chat-offline");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, take } = load();
  session().connect();
  session().send(LARGER, HOME);
  const id = session().unsent[0]?.id ?? "";
  assert.equal(session().wasSaid(id), true);
  session().takeAway("another");
  assert.equal(session().unsent.length, 1);
  t.mock.timers.tick(3_000);
  take();

  session().takeAway(id);
  assert.deepEqual(take(), ["withdrawn"]);
  assert.deepEqual(session().unsent, []);
  assert.equal(session().wasTakenBack(id), true);
  assert.equal(session().offline, true);
  assert.equal(session().connection, "lost");

  session().connect();
  assert.equal(session().offline, false);
  assert.equal(session().ready, true);
});

test("CPNL-0050 a new conversation is empty at once and is made with its first message", async (t) => {
  const { chats, kept, load, settle, step } = openBrowser(t, "chat-by-hand");
  const calls: PropertyKey[] = [];
  const made: string[] = [];
  const { session, take } = load(
    new Proxy(
      {
        ...chats,
        create(id: string) {
          made.push(id);
          return chats.create(id);
        },
      },
      {
        get(target, name: keyof Chats) {
          calls.push(name);
          return target[name];
        },
      },
    ),
  );
  session().connect();
  session().send(LARGER, HOME);
  await settle();
  const first = session().thread.id;
  assert.deepEqual(made, [first]);
  await step(3);
  take();
  session().startNew();
  assert.deepEqual(take(), []);
  assert.equal(session().thread.id, first);
  assert.equal(kept.get(KEY), first);

  await step(10);
  assert.equal(take().at(-1), "ended complete");
  calls.length = 0;
  session().startNew();
  assert.deepEqual(take(), ["ended left"]);
  assert.equal(kept.size, 0);
  assert.equal(session().thread.id, null);
  assert.equal(session().ready, true);
  await settle();
  assert.deepEqual(calls, []);

  session().send("And the button", HOME);
  await settle();
  assert.equal(made.length, 2);
  assert.notEqual(made[1], first);
  assert.equal(session().thread.id, made[1]);
  assert.equal(kept.get(KEY), made[1]);
  assert.equal(take()[0], "said typed: And the button");
});

test("the sentence of a month that is used up stays until a message is taken again", async (t) => {
  const { chats, load, settle } = openBrowser(t, "chat-by-hand");
  const words = monthUsedUp("February 1, 2027");
  const faults = [
    new DataFault({ code: MONTH_USED_UP, kind: "said-no", text: words }),
    new DataFault({ code: "sample.refused", kind: "said-no" }),
  ];
  const { session } = load({
    ...chats,
    send(message) {
      const fault = faults.shift();
      return fault === undefined ? chats.send(message) : Promise.reject(fault);
    },
  });
  session().connect();
  assert.equal(session().monthRefused, null);
  for (const text of ["First", "Second"]) {
    session().send(text, HOME);
    await settle();
    assert.equal(session().monthRefused, words);
  }
  session().send("Third", HOME);
  await settle();
  assert.equal(session().monthRefused, null);
});

test("a conversation that could not be deleted stays, and one that was gone already is gone", async (t) => {
  const gone = new DataFault({ code: "chat.not_found", kind: "said-no" });

  /** A conversation whose first message is being answered, with an engine that is another one in what `change` gives. */
  async function talk(
    t: TestContext,
    change: (chats: Chats) => Partial<Chats> = () => ({}),
  ) {
    const browser = openBrowser(t, "chat-by-hand");
    const asked = { ...browser.chats, ...change(browser.chats) };
    const removed: string[] = [];
    const { session, take } = browser.load({
      ...asked,
      remove(id) {
        removed.push(id);
        return asked.remove(id);
      },
    });
    session().connect();
    session().deleteOpen();
    assert.deepEqual(removed, []);
    assert.equal(session().canSwitch, true);
    session().send(LARGER, HOME);
    assert.equal(session().canSwitch, false);
    await browser.settle();
    await browser.step(3);
    take();
    return { ...browser, session, take, removed, first: session().thread.id };
  }

  await t.test("it is asked for once, also during an answer", async (t) => {
    const { session, take, kept, told, settle, step, removed, first } =
      await talk(t);
    session().deleteOpen();
    session().deleteOpen();
    assert.equal(session().thread.id, first);
    await settle();
    assert.deepEqual(removed, [first]);
    assert.deepEqual(take(), ["ended left"]);
    assert.equal(session().thread.id, null);
    assert.equal(session().streaming, false);
    assert.equal(session().ready, true);
    assert.equal(session().canSwitch, true);
    assert.equal(kept.size, 0);
    assert.deepEqual(told, []);

    await step();
    assert.deepEqual(take(), []);
    session().send("And the button", HOME);
    await settle();
    await step(13);
    assert.equal(take().at(-1), "ended complete");
    assert.notEqual(kept.get(KEY), first);
  });

  await t.test("one that was gone already is an empty one", async (t) => {
    const { session, kept, told, settle } = await talk(t, () => ({
      remove: () => Promise.reject(gone),
    }));
    session().deleteOpen();
    await settle();
    assert.equal(session().thread.id, null);
    assert.equal(session().ready, true);
    assert.equal(kept.size, 0);
    assert.deepEqual(told, []);
  });

  await t.test("after another fault it can be deleted again", async (t) => {
    const faults = [
      new DataFault({
        code: "sample.refused",
        kind: "said-no",
        text: "The server said no.",
      }),
    ];
    const { session, take, kept, told, settle, step, removed, first } =
      await talk(t, (chats) => ({
        remove(id) {
          const fault = faults.shift();
          return fault === undefined ? chats.remove(id) : Promise.reject(fault);
        },
      }));
    session().deleteOpen();
    await settle();
    assert.deepEqual(told, ["The server said no."]);
    assert.equal(session().thread.id, first);
    assert.equal(session().streaming, true);
    assert.equal(kept.get(KEY), first);
    await step(10);
    assert.equal(take().at(-1), "ended complete");

    session().deleteOpen();
    await settle();
    assert.deepEqual(removed, [first, first]);
    assert.equal(session().thread.id, null);
    assert.equal(told.length, 1);
  });

  for (const isHeardFirst of [false, true])
    await t.test(
      isHeardFirst
        ? "what is unsent in it goes with it, also where its end is heard before the answer"
        : "what is unsent in it goes with it",
      async (t) => {
        /** Gives the answer to the deleting. */
        let answer = () => {};
        /** Lets the page hear that the conversation is gone. */
        let end = () => {};
        const { session, kept, told, settle } = await talk(t, (chats) => ({
          remove: () =>
            new Promise((done) => {
              answer = done;
            }),
          // The first message alone has an answer.
          send: (message) =>
            message.text === LARGER
              ? chats.send(message)
              : new Promise(() => {}),
          follow: (id, into, signal) =>
            Promise.race([
              chats.follow(id, into, signal),
              new Promise<void>((_, fail) => {
                end = () => fail(gone);
              }),
            ]),
        }));
        session().send("And the button", HOME);
        session().send("And the price", HOME);
        await settle();
        assert.equal(session().unsent.length, 2);

        session().deleteOpen();
        if (isHeardFirst) end();
        else answer();
        await settle();
        assert.equal(session().thread.id, null);
        assert.deepEqual(session().unsent, []);
        assert.equal(session().returned, null);
        assert.equal(session().canSwitch, true);
        assert.equal(kept.size, 0);
        answer();
        await settle();
        assert.equal(session().ready, true);
        assert.deepEqual(told, []);
      },
    );
});
