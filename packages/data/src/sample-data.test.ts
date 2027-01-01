import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "./fault.ts";
import { sampleData, sampleStateOf, type SampleState } from "./sample-data.ts";

/** What each call answers in one state: its answer in one word, or the kind of its fault. */
async function answersOf(state: SampleState) {
  const calls = {
    session: async ({ signIn }) => (await signIn.read())?.emailAddress ?? null,
    person: async ({ people }) => (await people.read()).emailAddress,
  } satisfies Record<
    string,
    (data: ReturnType<typeof sampleData>) => Promise<unknown>
  >;
  const answers: Record<string, unknown> = {};
  for (const [name, call] of Object.entries(calls)) {
    answers[name] = await call(sampleData(state)).catch((fault: unknown) => {
      assert.ok(fault instanceof DataFault);
      return fault.kind;
    });
  }
  return answers;
}

test("DFND-0100 the sample answers all calls in its four states, and without the word at the start of the server nothing of it is given, whatever cookie the browser sends", async () => {
  assert.deepEqual(await answersOf("signed-in"), {
    session: "mira@shop.example",
    person: "mira@shop.example",
  });
  assert.deepEqual(await answersOf("signed-out"), {
    session: null,
    person: "refused",
  });
  assert.deepEqual(await answersOf("refused"), {
    session: "refused",
    person: "refused",
  });
  assert.deepEqual(await answersOf("no-answer"), {
    session: "no-answer",
    person: "no-answer",
  });

  for (const cookie of [undefined, "signed-in", "second-person", "other"])
    for (const word of [undefined, "", "0", "true"])
      assert.equal(sampleStateOf(word, cookie), null);
  assert.equal(sampleStateOf("1", undefined), "signed-in");
  assert.equal(sampleStateOf("1", "second-person"), "second-person");
  assert.equal(sampleStateOf("1", "other"), "signed-in");
});
