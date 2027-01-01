import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Thread } from "./chats.ts";
import {
  sampleThreads,
  THREAD_SAMPLES,
  type ThreadSample,
} from "./sample-threads.ts";
import { makeThreads } from "./threads.ts";

/** A store over one state of the sample, on a clock that the test moves. */
function pageOf(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  /** Lets the answer come that is on its way. */
  async function answered(): Promise<void> {
    t.mock.timers.tick(1);
    await new Promise<void>((over) => setImmediate(over));
  }
  return async (name: ThreadSample) => {
    const told: string[] = [];
    const store = makeThreads(sampleThreads(name), {
      tell: (sentence) => told.push(sentence),
      gone: () => {},
    });
    const now = store.getState;
    now().load();
    await answered();
    return {
      now,
      told,
      titles: () => now().threads.map((each) => each.title),
      async show(state: Thread["state"]) {
        now().show(state);
        await answered();
      },
      /** Runs one act, and the reading behind it. */
      async act(act: "archive" | "remove", id: string) {
        const done = now()[act](id);
        await answered();
        await answered();
        return done;
      },
    };
  };
}

test("each state of the sample has the conversations that its name says", async (t) => {
  const open = pageOf(t);
  const table: Record<
    ThreadSample,
    [shown: number, total: number, loading: boolean, fault: string | undefined]
  > = {
    several: [3, 3, false, undefined],
    many: [20, 47, false, undefined],
    none: [0, 0, false, undefined],
    failed: [0, 0, false, "no-answer"],
    silent: [0, 0, true, undefined],
    refused: [3, 3, false, undefined],
  };
  for (const name of THREAD_SAMPLES) {
    const { now } = await open(name);
    const { threads, total, loading, fault } = now();
    assert.deepEqual(
      [threads.length, total, loading, fault?.kind],
      table[name],
      name,
    );
  }

  const many = await open("many");
  await many.show("archived");
  assert.deepEqual(many.titles(), ["Conversation 48", "Conversation 49"]);

  const several = await open("several");
  assert.deepEqual(several.now().threads, [
    {
      id: "thread-1",
      title: "Make the title larger",
      state: "open",
      byMemberId: "person-1",
      at: new Date("2026-06-01T11:48:00Z"),
    },
    {
      id: "thread-2",
      title: "Add a page that says who we are",
      state: "open",
      byMemberId: "person-2",
      at: new Date("2026-06-01T09:00:00Z"),
    },
    {
      id: "thread-3",
      title: "",
      state: "open",
      byMemberId: "person-1",
      at: new Date("2026-05-30T12:00:00Z"),
    },
  ]);
  await several.show("archived");
  assert.deepEqual(several.titles(), ["Change the colour of the buttons"]);

  await several.show("open");
  assert.equal(await several.act("archive", "thread-1"), true);
  assert.equal(several.now().total, 2);
  await several.show("archived");
  assert.deepEqual(several.titles(), [
    "Make the title larger",
    "Change the colour of the buttons",
  ]);
  assert.equal(await several.act("remove", "thread-1"), true);
  assert.deepEqual(several.titles(), ["Change the colour of the buttons"]);
  // Other calls of the same state have a list of their own.
  assert.equal((await open("several")).now().total, 3);

  const refused = await open("refused");
  for (const act of ["archive", "remove"] as const)
    assert.equal(await refused.act(act, "thread-1"), false);
  assert.deepEqual(refused.told, [
    "The server said no.",
    "The server said no.",
  ]);
  assert.equal(refused.now().total, 3);
});

test("a conversation that is not in the sample can be neither put aside nor deleted", async () => {
  const calls = sampleThreads("none");
  for (const act of ["archive", "remove"] as const)
    await assert.rejects(calls[act]("thread-1"), {
      name: "DataFault",
      code: "chat.not_found",
      kind: "said-no",
    });
});
