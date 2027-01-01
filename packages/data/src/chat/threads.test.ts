import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import type { Chats, Thread } from "./chats.ts";
import { makeThreads } from "./threads.ts";

const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });
const refused = new DataFault({ code: "unauthenticated", kind: "refused" });
const saidNo = new DataFault({
  code: "sample.refused",
  kind: "said-no",
  text: "The server said no.",
});
const notFound = new DataFault({ code: "chat.not_found", kind: "said-no" });

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

/** The ids with these numbers, both ends among them. */
function numbers(from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, index) =>
    String(from + index),
  );
}

/** An engine with `open` conversations and `aside` more that were put aside. Their ids are their numbers. */
function engineOf(open: number, aside = 0) {
  let threads: Thread[] = numbers(1, open + aside).map((id, index) => ({
    id,
    title: `Conversation ${id}`,
    state: index < open ? "open" : "archived",
    byMemberId: null,
    at: new Date(Date.UTC(2026, 5, 1, 12) - index * 60_000),
  }));
  /** What was asked for, in its order. */
  const asked: string[] = [];
  /** The answers that wait for the test, the oldest first. */
  const waiting: { go(fault?: Error): Promise<void>; signal?: AbortSignal }[] =
    [];
  const engine = {
    asked,
    waiting,
    /** Whether an answer waits until the test lets it go. */
    holds: false,
    /** What the calls fail with from now on. */
    fault: null as Error | null,
    /** Something is said in a conversation: it goes to the top. */
    say(id: string, title: string): void {
      const said = threads.filter((each) => each.id === id);
      const others = threads.filter((each) => each.id !== id);
      threads = [...said.map((each) => ({ ...each, title })), ...others];
    },
  };

  /** Writes a call down and answers it, at once or when the test says so. */
  function answer<T>(
    call: string,
    work: () => T,
    signal?: AbortSignal,
  ): Promise<T> {
    asked.push(call);
    const { promise, resolve, reject } = Promise.withResolvers<T>();
    function go(fault = engine.fault): void {
      if (fault) reject(fault);
      else resolve(work());
    }
    if (engine.holds)
      waiting.push({
        signal,
        go(fault) {
          go(fault);
          return settled();
        },
      });
    else go();
    return promise;
  }

  const chats: Pick<Chats, "list" | "archive" | "remove"> = {
    list: ({ state, page, size }, signal) =>
      answer(
        `${state} ${page}`,
        () => {
          const all = threads.filter((each) => each.state === state);
          return {
            threads: all.slice((page - 1) * size, page * size),
            total: all.length,
          };
        },
        signal,
      ),
    archive: (id) =>
      answer(`archive ${id}`, () => {
        threads = threads.map((each) =>
          each.id === id ? { ...each, state: "archived" } : each,
        );
        return threads.filter((each) => each.id === id)[0];
      }),
    remove: (id) =>
      answer(`remove ${id}`, () => {
        threads = threads.filter((each) => each.id !== id);
      }),
  };
  return { engine, chats };
}

/** The store over such an engine, with what it tells. */
function pageOf(open: number, aside = 0) {
  const { engine, chats } = engineOf(open, aside);
  const told: string[] = [];
  const gone: string[] = [];
  const { getState: now, subscribe } = makeThreads(chats, {
    tell: (sentence) => told.push(sentence),
    gone: (id) => gone.push(id),
  });
  return {
    engine,
    told,
    gone,
    now,
    subscribe,
    ids: () => now().threads.map((each) => each.id),
    async load() {
      now().load();
      await settled();
    },
    async more() {
      now().more();
      await settled();
    },
  };
}

test("CPNL-0240 reading on shows each conversation once, also when something was said meanwhile", async () => {
  const { engine, now, ids, more } = pageOf(47);
  assert.deepEqual(engine.asked, []);
  now().load();
  // While a page is on its way, reading on asks for none.
  assert.equal(now().loading, true);
  now().more();
  await settled();
  assert.deepEqual(ids(), numbers(1, 20));
  assert.equal(now().total, 47);
  await more();
  assert.deepEqual(ids(), numbers(1, 40));
  await more();
  assert.deepEqual(ids(), numbers(1, 47));
  await more();
  assert.equal(now().loading, false);
  assert.deepEqual(engine.asked, ["open 1", "open 2", "open 3"]);

  const other = pageOf(47);
  await other.load();
  other.engine.say("30", "Make it blue");
  const counts: number[] = [];
  for (let time = 0; time < 3; time += 1) {
    await other.more();
    counts.push(other.now().threads.length);
    assert.equal(new Set(other.ids()).size, other.ids().length);
  }
  assert.deepEqual(counts, [39, 46, 47]);
  assert.deepEqual(other.ids(), ["30", ...numbers(1, 29), ...numbers(31, 47)]);
  assert.equal(other.now().threads[0].title, "Make it blue");
  assert.deepEqual(
    other.engine.asked,
    [1, 2, 2, 3, 3, 1].map((page) => `open ${page}`),
  );
});

test("a page that brings nothing new is followed by the next one, and what it brings again keeps its place and gets its newer title", async () => {
  const { engine, now, ids, load, more, subscribe } = pageOf(47);
  await load();
  engine.say("20", "Make it blue");
  // The whole first page is new now, and the second one has those that are shown.
  for (const id of numbers(28, 47)) engine.say(id, "Make it red");
  let changes = 0;
  const stop = subscribe(() => (changes += 1));
  await more();
  stop();
  assert.deepEqual(ids(), numbers(1, 27));
  assert.equal(now().threads[19].title, "Make it blue");
  assert.equal(now().total, 47);
  assert.deepEqual(engine.asked, ["open 1", "open 2", "open 3"]);
  // It began and it ended: no half of it was shown.
  assert.equal(changes, 2);

  // Reading anew takes the place of everything.
  await load();
  assert.deepEqual(ids(), numbers(28, 47).reverse());
});

test("CPNL-0241 after one was deleted none is left out", async () => {
  const { engine, now, ids, load, more, gone } = pageOf(47);
  await load();
  engine.holds = true;
  const deleted = now().remove("5");
  assert.deepEqual([...now().acting], ["5"]);
  assert.equal(now().threads.length, 20);
  await engine.waiting[0].go();
  assert.equal(await deleted, true);
  assert.deepEqual(gone, ["5"]);
  assert.equal(now().acting.size, 0);
  assert.equal(now().threads.length, 19);
  assert.equal(now().total, 46);
  await engine.waiting[1].go();
  assert.deepEqual(ids(), [...numbers(1, 4), ...numbers(6, 21)]);
  assert.equal(now().total, 46);

  engine.holds = false;
  await more();
  assert.equal(now().threads.length, 40);
  assert.equal(ids()[20], "22");
  const before = ids();
  assert.equal(await now().remove("45"), true);
  await settled();
  assert.deepEqual(ids(), before);
  assert.equal(now().total, 45);
});

test("CPNL-0242 those that were put aside are a list of their own, and a late answer for the other one is dropped", async () => {
  const { engine, now, ids, load, told } = pageOf(47, 3);
  await load();
  engine.holds = true;
  now().more();
  now().show("archived");
  assert.deepEqual(ids(), []);
  assert.equal(now().total, 0);
  assert.equal(now().state, "archived");
  const [late, aside] = engine.waiting;
  assert.equal(late.signal?.aborted, true);
  await aside.go();
  assert.deepEqual(ids(), ["48", "49", "50"]);
  const shown = now();
  await late.go();
  assert.equal(now(), shown);

  const count = engine.asked.length;
  now().show("archived");
  assert.equal(engine.asked.length, count);
  now().show("open");
  assert.equal(engine.asked.at(-1), "open 1");
  await engine.waiting[2].go();
  assert.deepEqual(ids(), numbers(1, 20));

  // A late fault is dropped as well.
  now().load();
  now().load();
  await engine.waiting[3].go(noAnswer);
  assert.equal(now().fault, null);
  assert.equal(now().loading, true);
  now().end();
  assert.equal(engine.waiting[4].signal?.aborted, true);
  const last = now();
  await engine.waiting[4].go();
  now().load();
  now().more();
  now().show("archived");
  assert.equal(now(), last);
  assert.equal(last.loading, false);
  assert.equal(engine.waiting.length, 5);
  assert.deepEqual(told, []);
});

test("an act that is on its way when another person signs in tells nothing, and a new one is not begun", async () => {
  for (const fault of [undefined, saidNo, notFound]) {
    const { engine, now, load, told, gone } = pageOf(3);
    await load();
    engine.holds = true;
    const acts = [now().remove("1"), now().archive("2")];
    now().end();
    const last = now();
    for (const each of engine.waiting) await each.go(fault);
    assert.deepEqual(await Promise.all(acts), [false, false]);
    assert.equal(await now().remove("3"), false);
    assert.equal(now(), last);
    assert.deepEqual([told, gone], [[], []]);
    assert.deepEqual(engine.asked, ["open 1", "remove 1", "archive 2"]);
  }
});

test("CPNL-0243 a reading that fails leaves the list and is told once, and not where nothing is shown", async () => {
  const { engine, now, load, told } = pageOf(3);
  engine.fault = noAnswer;
  await load();
  assert.equal(now().fault?.kind, "no-answer");
  assert.equal(now().loading, false);
  assert.deepEqual(told, []);

  engine.fault = null;
  await load();
  assert.equal(now().fault, null);
  const { threads } = now();
  assert.equal(threads.length, 3);

  engine.fault = noAnswer;
  await load();
  assert.equal(now().threads, threads);
  assert.equal(now().total, 3);
  assert.equal(now().fault, noAnswer);
  assert.deepEqual(told, ["Check your connection, then try again."]);

  engine.fault = refused;
  await load();
  assert.equal(now().fault, refused);
  assert.equal(await now().remove("1"), false);
  assert.equal(await now().archive("1"), false);
  assert.equal(now().threads, threads);
  assert.equal(told.length, 1);
});

test("CPNL-0244 the list is read when it is asked for and after an act, and never by itself", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const { engine, now, ids, load, more } = pageOf(47);
  await load();
  await more();
  assert.equal(await now().archive("5"), true);
  await settled();
  assert.deepEqual(ids(), [...numbers(1, 4), ...numbers(6, 40)]);
  assert.equal(now().total, 46);
  const asked = ["open 1", "open 2", "archive 5", "open 1"];
  assert.deepEqual(engine.asked, asked);

  t.mock.timers.tick(3_600_000);
  await settled();
  assert.deepEqual(engine.asked, asked);
});

test("one that is put aside stays in the list of those that were", async () => {
  const { engine, now, ids, load } = pageOf(1, 2);
  await load();
  engine.holds = true;
  const aside = now().archive("1");
  now().show("archived");
  await engine.waiting[0].go();
  assert.equal(await aside, true);
  await engine.waiting[2].go();
  assert.deepEqual(ids(), ["1", "2", "3"]);
  assert.equal(now().total, 3);

  const again = now().archive("2");
  await engine.waiting[3].go();
  assert.equal(await again, true);
  assert.deepEqual(ids(), ["1", "2", "3"]);
  assert.equal(now().total, 3);
});

test("CPNL-0091 only an answer, or that it is gone already, takes a conversation away", async () => {
  const { engine, now, ids, load, told, gone } = pageOf(3);
  await load();
  const { threads } = now();
  engine.fault = saidNo;
  assert.equal(await now().remove("1"), false);
  assert.equal(now().threads, threads);
  assert.equal(now().total, 3);
  assert.equal(now().acting.size, 0);
  assert.deepEqual(told, ["The server said no."]);
  assert.deepEqual(gone, []);

  engine.fault = null;
  engine.holds = true;
  const first = now().remove("1");
  assert.equal(await now().remove("1"), false);
  assert.equal(await now().archive("1"), false);
  assert.deepEqual(engine.asked, ["open 1", "remove 1", "remove 1"]);
  await engine.waiting[0].go(notFound);
  assert.equal(await first, true);
  assert.deepEqual(ids(), ["2", "3"]);
  assert.deepEqual(gone, ["1"]);
  assert.equal(told.length, 1);

  const unread = pageOf(3);
  unread.engine.fault = notFound;
  assert.equal(await unread.now().remove("9"), true);
  await settled();
  assert.deepEqual(unread.gone, ["9"]);
  assert.deepEqual(unread.told, []);
  assert.equal(unread.now().total, 0);
  assert.deepEqual(unread.engine.asked, ["remove 9"]);
});
