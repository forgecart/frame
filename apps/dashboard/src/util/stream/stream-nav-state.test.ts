import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ANSWER_NAVIGATION_STATE,
  isAnswerNavigation,
  turnStampOf,
  withTurnStamp,
} from "./stream-nav-state.ts";

test("DFRM-0004 the stamp of a turn is read back from the state of a history entry and leaves everything else there as it was; an entry without a stamp gives none", () => {
  const state = { place: 3, page: { open: true } };
  const stamped = withTurnStamp(state, "s.1");
  assert.equal(turnStampOf(stamped), "s.1");
  const { place, page, ...stamp } = stamped;
  assert.deepEqual({ place, page }, state);
  assert.equal(Object.keys(stamp).length, 1);
  assert.deepEqual(state, { place: 3, page: { open: true } });

  // A later stamp takes the place of the one before it.
  assert.deepEqual(withTurnStamp(stamped, "s.2"), withTurnStamp(state, "s.2"));
  assert.equal(turnStampOf(withTurnStamp(null, "s.1")), "s.1");

  for (const without of [null, undefined, "s.1", {}, state])
    assert.equal(turnStampOf(without), null);
});

test("a navigation that an answer starts is told from every other, also once it is stamped", () => {
  assert.equal(isAnswerNavigation(ANSWER_NAVIGATION_STATE), true);
  assert.equal(
    isAnswerNavigation(withTurnStamp(ANSWER_NAVIGATION_STATE, "s.1")),
    true,
  );
  for (const other of [null, "answer", {}, withTurnStamp(null, "s.1")])
    assert.equal(isAnswerNavigation(other), false);
});
