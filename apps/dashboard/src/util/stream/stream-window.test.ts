import assert from "node:assert/strict";
import { test } from "node:test";

import type { StreamState } from "../../type/stream/stream.types.ts";
import {
  appendPage,
  centreOn,
  freshOn,
  holdTurn,
  touchTurn,
} from "./stream-turns.ts";
import { familyHolders, turnLiveness } from "./stream-window.ts";

/** A page for each family in the list, `null` for a page that shares its data with none. */
function column(...families: readonly (string | null)[]): StreamState {
  const [first = null, ...others] = families;
  return others.reduce<StreamState>(
    (state, family) => appendPage(state, "/page", { family, host: null }),
    freshOn("s", "", "/page", { family: first, host: null }),
  );
}

/** The numbers of the pages that are drawn. */
function drawn(state: StreamState): readonly number[] {
  return [...turnLiveness(state).values()].flatMap((liveness, index) =>
    liveness === "live" ? [index + 1] : [],
  );
}

test("DFRM-0022 five pages on each side of the one in sight are drawn, and one that holds something unsaved wherever it stands", () => {
  const twenty = column(...Array.from({ length: 20 }, () => null));
  assert.equal(turnLiveness(twenty).size, 20);

  const middle = centreOn(twenty, "s.10");
  assert.deepEqual(drawn(middle), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual(drawn(centreOn(twenty, "s.1")), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(drawn(centreOn(twenty, "s.20")), [15, 16, 17, 18, 19, 20]);

  const kept = touchTurn(holdTurn(middle, "s.1", true), "s.20", true);
  assert.deepEqual(drawn(kept), [1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20]);
});

test("of the pages that share their data one is drawn: the nearest, or the one that holds something typed", () => {
  const four = centreOn(column("orders", null, "orders", "orders"), "s.4");
  assert.deepEqual(drawn(four), [2, 4]);

  const typed = touchTurn(four, "s.1", true);
  assert.deepEqual(drawn(typed), [1, 2]);
  assert.equal(familyHolders(typed).get("orders"), typed.turns[0]);
});
