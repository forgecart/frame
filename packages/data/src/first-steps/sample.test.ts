import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { sampleStateOf, type SampleState } from "../sample-data.ts";
import { FIRST_STEPS, type FirstSteps } from "./first-steps.ts";
import { FIRST_STEPS_STATES, sampleFirstSteps } from "./sample.ts";

test("each state of the sample answers as its name says, and the cookie chooses it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });

  /** What is told on each step, in their order: done, the code and the kind of a fault, or nothing. */
  async function answersOf({ isDone }: FirstSteps) {
    const { signal } = new AbortController();
    const answers: unknown[] = FIRST_STEPS.map(() => "nothing");
    for (const [index, step] of FIRST_STEPS.entries())
      void isDone(step, signal).then(
        (done) => (answers[index] = done),
        (fault: unknown) => {
          assert.ok(fault instanceof DataFault);
          answers[index] = `${fault.code} ${fault.kind}`;
        },
      );
    t.mock.timers.tick(1);
    await new Promise<void>((over) => setImmediate(over));
    return answers;
  }

  const table: Record<(typeof FIRST_STEPS_STATES)[number], unknown[]> = {
    "first-steps-none": [false, false, false],
    "first-steps-one": [true, false, false],
    "first-steps-two": [true, true, false],
    "first-steps-all": [true, true, true],
    "first-steps-no-answer": [true, "unavailable no-answer", false],
    "first-steps-silent": [true, "nothing", false],
  };
  for (const name of FIRST_STEPS_STATES) {
    const state = sampleStateOf("1", name);
    assert.equal(state, name);
    assert.deepEqual(
      await answersOf(sampleFirstSteps(name)),
      table[name],
      name,
    );
  }

  const source = sampleFirstSteps("first-steps-no-answer");
  await answersOf(source);
  for (const time of ["second", "third"])
    assert.deepEqual(await answersOf(source), [true, true, false], time);

  // In the other states no step is done, and the faults are the ones of every other call.
  const others: [SampleState, unknown][] = [
    ["signed-in", false],
    ["second-person", false],
    ["without-rights", false],
    ["publish-live", false],
    ["signed-out", "unauthenticated refused"],
    ["refused", "unauthenticated refused"],
    ["no-answer", "unavailable no-answer"],
  ];
  for (const [name, answer] of others)
    assert.deepEqual(
      await answersOf(sampleFirstSteps(name)),
      [answer, answer, answer],
      name,
    );
});
