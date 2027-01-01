import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import type { FirstStep } from "./first-steps.ts";
import { makeFirstSteps } from "./store.ts";

const OPEN = { storefront: false, domain: false, publish: false };
const ALL = { storefront: true, domain: true, publish: true };
const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

/** A store whose questions end when the test says so. */
function storeOf() {
  const questions: {
    step: FirstStep;
    signal: AbortSignal;
    end: PromiseWithResolvers<boolean>;
  }[] = [];
  const { getState } = makeFirstSteps({
    isDone(step, signal) {
      const end = Promise.withResolvers<boolean>();
      questions.push({ step, signal, end });
      return end.promise;
    },
  });
  const { ask, dismiss, shopIs, end } = getState();

  /** Ends the newest question on each of these steps, with an answer or with a fault. */
  async function answer(answers: Partial<Record<FirstStep, boolean | Error>>) {
    for (const [step, told] of Object.entries(answers)) {
      const question = questions.findLast((one) => one.step === step);
      if (told instanceof Error) question?.end.reject(told);
      else question?.end.resolve(told);
    }
    await settled();
  }

  return {
    ask,
    dismiss,
    shopIs,
    end,
    questions,
    answer,
    known() {
      const { done, answered, dismissed } = getState();
      return { done, answered, dismissed };
    },
  };
}

test("HOME-0020 the three questions leave together, each answer goes in alone, and the store says answered only when each has ended once, by an answer or by a fault", async () => {
  const { ask, answer, known, questions } = storeOf();
  assert.deepEqual(known(), { done: OPEN, answered: false, dismissed: false });
  assert.equal(questions.length, 0);

  ask();
  assert.deepEqual(
    questions.map(({ step }) => step),
    ["storefront", "domain", "publish"],
  );
  assert.equal(new Set(questions.map(({ signal }) => signal)).size, 1);

  await answer({ publish: true });
  assert.deepEqual(known().done, { ...OPEN, publish: true });
  assert.equal(known().answered, false);
  await answer({ storefront: true });
  assert.deepEqual(known().done, { ...ALL, domain: false });
  assert.equal(known().answered, false);
  await answer({ domain: noAnswer });
  assert.deepEqual(known().done, { ...ALL, domain: false });
  assert.equal(known().answered, true);

  // It stays true while the next asking is on its way.
  ask();
  assert.equal(questions.length, 6);
  assert.equal(known().answered, true);
});

test("HOME-0021 a question that fails leaves its step as it was and the other two as answered; the next asking puts it right, and a no after a yes opens the step again", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const { ask, answer, known, questions } = storeOf();
  ask();
  await answer({ storefront: true, domain: noAnswer, publish: false });
  assert.deepEqual(known().done, { ...OPEN, storefront: true });

  // Nothing is asked again by itself. A step that was done stays so after a fault.
  assert.equal(questions.length, 3);
  ask();
  await answer({ storefront: noAnswer, domain: true, publish: false });
  assert.deepEqual(known().done, { ...ALL, publish: false });

  ask();
  await answer({ storefront: false, domain: true, publish: false });
  assert.deepEqual(known().done, { ...OPEN, domain: true });
  assert.equal(error.mock.callCount(), 0);

  const ownFault = new TypeError("a fault of our own code");
  ask();
  await answer({ storefront: true, domain: ownFault, publish: false });
  assert.deepEqual(known().done, { ...ALL, publish: false });
  assert.equal(known().answered, true);
  assert.deepEqual(
    error.mock.calls.map((call) => call.arguments),
    [[ownFault]],
  );
  // That question has ended too, so the next asking leaves.
  ask();
  assert.equal(questions.length, 15);
});

test("HOME-0022 another open shop empties the store, and an answer that was on its way for the shop before changes nothing", async () => {
  const { ask, answer, dismiss, known, questions, shopIs } = storeOf();
  const asNew = { done: OPEN, answered: false, dismissed: false };
  // From no shop to the first one nothing changes, and neither with the same shop again.
  ask();
  shopIs("shop-1");
  await answer({ storefront: true, domain: false, publish: false });
  ask();
  await answer({ domain: true });
  dismiss();
  shopIs("shop-1");
  const before = {
    done: { ...ALL, publish: false },
    answered: true,
    dismissed: true,
  };
  assert.deepEqual(known(), before);
  assert.equal(questions[5].signal.aborted, false);

  shopIs("shop-2");
  assert.deepEqual(known(), asNew);
  assert.equal(questions[5].signal.aborted, true);
  await answer({ storefront: true, publish: true });
  assert.deepEqual(known(), asNew);
  // The store does not ask by itself.
  assert.equal(questions.length, 6);

  // What is late for one shop does not count as an answer for the next one either.
  ask();
  shopIs("shop-3");
  ask();
  for (const { end } of questions.slice(6, 9)) end.resolve(true);
  await settled();
  assert.deepEqual(known(), asNew);
  await answer({ storefront: false, domain: false, publish: true });
  assert.deepEqual(known(), {
    ...asNew,
    done: { ...OPEN, publish: true },
    answered: true,
  });

  // No open shop is another one too.
  shopIs(null);
  assert.deepEqual(known(), asNew);
});

test("HOME-0023 while an asking is on its way a second one sends nothing", async () => {
  const { ask, answer, questions } = storeOf();
  ask();
  ask();
  assert.equal(questions.length, 3);
  await answer({ storefront: true, domain: false });
  ask();
  assert.equal(questions.length, 3);
  await answer({ publish: false });
  ask();
  assert.equal(questions.length, 6);
});

test("HOME-0024 after the guide was put away, and once all three steps are done, nothing is asked any more; another shop is asked all the same", async () => {
  const { ask, answer, dismiss, known, questions, shopIs } = storeOf();
  shopIs("shop-1");
  dismiss();
  ask();
  assert.equal(known().dismissed, true);
  assert.equal(questions.length, 0);

  shopIs("shop-2");
  ask();
  assert.equal(questions.length, 3);
  await answer(ALL);
  assert.deepEqual(known().done, ALL);
  ask();
  assert.equal(questions.length, 3);

  shopIs("shop-3");
  ask();
  assert.equal(questions.length, 6);
});

test("HOME-0025 two stores side by side share nothing, so two people on one server see each their own", async () => {
  const first = storeOf();
  const second = storeOf();
  first.ask();
  await first.answer(ALL);
  first.dismiss();
  assert.deepEqual(first.known(), {
    done: ALL,
    answered: true,
    dismissed: true,
  });
  assert.deepEqual(second.known(), {
    done: OPEN,
    answered: false,
    dismissed: false,
  });
  second.ask();
  assert.equal(second.questions.length, 3);
});

test("an asking that was broken off changes nothing and is no fault, and a later one works as before", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const { ask, answer, end, known, questions } = storeOf();
  ask();
  end();
  assert.equal(questions[0].signal.aborted, true);
  await answer({
    storefront: true,
    domain: noAnswer,
    publish: new DOMException("This was broken off.", "AbortError"),
  });
  assert.deepEqual(known(), { done: OPEN, answered: false, dismissed: false });
  assert.equal(error.mock.callCount(), 0);

  ask();
  assert.equal(questions.length, 6);
  assert.equal(questions[3].signal.aborted, false);
  await answer(ALL);
  assert.deepEqual(known(), { done: ALL, answered: true, dismissed: false });
});
