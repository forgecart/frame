import assert from "node:assert/strict";
import { test } from "node:test";

import { makeGrowingText, type GrowingClock } from "./growing-text.service.ts";

interface Order {
  /** The milliseconds until it is done, or the next frame. */
  readonly at: number | "frame";
  readonly run: () => void;
}

/** A store on a clock that keeps what was ordered until the test runs it, and the number of changes it told. */
function growingText() {
  const orders = new Set<Order>();
  let ordered = 0;
  function order(at: Order["at"], run: () => void): () => void {
    const one = { at, run };
    orders.add(one);
    ordered += 1;
    return () => orders.delete(one);
  }
  const clock: GrowingClock = {
    frame: (run) => order("frame", run),
    after: order,
  };
  const { store, take, end } = makeGrowingText(clock);
  let changes = 0;
  store.subscribe(() => (changes += 1));
  return {
    take,
    end,
    state: store.getState,
    changes: () => changes,
    /** How much was ordered since the beginning, also what ran or was taken back. */
    ordered: () => ordered,
    /** What is on its way. */
    waiting: () => Array.from(orders, ({ at }) => at),
    /** Does what is on its way for the next frame, or for so many milliseconds. */
    run(at: Order["at"]) {
      for (const one of Array.from(orders)) {
        if (one.at !== at) continue;
        orders.delete(one);
        one.run();
      }
    },
  };
}

const text = (source: string, id = "text-1") => ({ id, source });

test("CPNL-0122 what comes within one frame is read once, and what shows nothing more changes nothing", () => {
  const growing = growingText();
  for (const source of ["You ", "You have ", "You have twelve"])
    growing.take([text(source)], true);
  assert.equal(growing.ordered(), 1);
  assert.deepEqual(growing.waiting(), ["frame"]);
  assert.deepEqual(growing.state().shown, []);

  growing.run("frame");
  assert.deepEqual(growing.state(), {
    shown: [{ id: "text-1", text: "You have twelve" }],
    isFresh: true,
  });
  assert.equal(growing.changes(), 1);

  growing.take([text("It is ")], true);
  growing.run("frame");
  const before = growing.state();
  assert.equal(before.shown[0]?.text, "It is ");

  growing.take([text("It is **")], true);
  assert.deepEqual(growing.waiting(), ["frame"]);
  growing.run("frame");
  assert.equal(growing.state(), before);
  assert.equal(growing.changes(), 2);

  growing.take([text("It is **")], true);
  assert.deepEqual(growing.waiting(), []);
  assert.equal(growing.state(), before);
});

test("CPNL-0123 a text of which nothing can be shown yet is not there", () => {
  const growing = growingText();
  growing.take([text("**"), text("   ", "text-2")], true);
  growing.run("frame");
  assert.deepEqual(growing.state(), { shown: [], isFresh: false });
  assert.equal(growing.changes(), 0);
});

test("CPNL-0124 two texts grow beside each other, and one that is whole goes at once", () => {
  const growing = growingText();
  const second = text("In a thread", "text-2");
  growing.take([text("In the chat"), second], true);
  growing.run("frame");
  const shown = growing.state().shown[1];
  assert.deepEqual(shown, { id: "text-2", text: "In a thread" });

  growing.take([text("In the chat it"), second], true);
  growing.run("frame");
  assert.equal(growing.state().shown[0]?.text, "In the chat it");
  assert.equal(growing.state().shown[1], shown);

  growing.take([text("In a thread it goes on", "text-2")], true);
  assert.deepEqual(growing.waiting(), [600, "frame"]);
  assert.equal(growing.state().shown.length, 1);
  assert.equal(growing.state().shown[0], shown);

  growing.run("frame");
  assert.deepEqual(growing.state().shown, [
    { id: "text-2", text: "In a thread it goes on" },
  ]);
});

test("CPNL-0125 for 600 milliseconds after a text became whole nobody has to say that the answer goes on, and not at all when it is over", () => {
  const growing = growingText();
  growing.take([text("Done")], true);
  growing.run("frame");
  growing.take([], true);
  assert.deepEqual(growing.state(), { shown: [], isFresh: true });
  assert.deepEqual(growing.waiting(), [600]);
  growing.run(600);
  assert.deepEqual(growing.state(), { shown: [], isFresh: false });

  growing.take([text("Done")], true);
  growing.run("frame");
  growing.take([], false);
  assert.deepEqual(growing.state(), { shown: [], isFresh: false });
  assert.deepEqual(growing.waiting(), []);
});

test("a rest that runs already begins anew, and the end of the answer takes back a frame and a rest", () => {
  const growing = growingText();
  growing.take([text("One"), text("Two", "text-2")], true);
  growing.run("frame");
  growing.take([text("Two", "text-2")], true);
  assert.equal(growing.ordered(), 2);
  growing.take([], true);
  assert.equal(growing.ordered(), 3);
  assert.deepEqual(growing.waiting(), [600]);

  growing.take([text("Three", "text-3")], true);
  assert.deepEqual(growing.waiting(), [600, "frame"]);
  growing.take([text("Three", "text-3")], false);
  assert.deepEqual(growing.waiting(), []);
  assert.deepEqual(growing.state(), { shown: [], isFresh: false });
});

test("CPNL-0126 when the part goes nothing is on its way any more, and it can come back", () => {
  const growing = growingText();
  const second = text("Two", "text-2");
  growing.take([text("One"), second], true);
  growing.run("frame");
  growing.take([text("One more")], true);
  assert.deepEqual(growing.waiting(), [600, "frame"]);

  const before = growing.state();
  const changes = growing.changes();
  growing.end();
  assert.deepEqual(growing.waiting(), []);
  assert.equal(growing.state(), before);
  assert.equal(growing.changes(), changes);

  growing.take([text("One more")], true);
  assert.deepEqual(growing.waiting(), ["frame"]);
  growing.run("frame");
  assert.deepEqual(growing.state().shown, [{ id: "text-1", text: "One more" }]);

  // Also when it was shown already as it is.
  const shown = growing.state();
  growing.end();
  growing.take([text("One more")], true);
  assert.deepEqual(growing.waiting(), ["frame"]);
  growing.run("frame");
  assert.equal(growing.state(), shown);
});
