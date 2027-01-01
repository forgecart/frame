import assert from "node:assert/strict";
import { test } from "node:test";

import { openPageOf, turnInView } from "./open-page.service.ts";
import { createStreamStore } from "./stream.service.ts";

const ADDRESS = "/dashboard/reports";

test("the open page is the one in view, and the address of the browser while there is none", () => {
  const stream = createStreamStore().getState;

  /** A page lands. Gives its id. */
  function land(url: string): string {
    const id = stream().land({
      verdict: stream().verdictFor({
        url,
        trigger: "imperative",
        replaceUrl: false,
        answer: false,
        restoredTurn: null,
      }),
      url,
      facts: { hasPage: true, frame: "turn", family: null, host: null },
      scope: "shop",
      wroteLocation: true,
    });
    assert.ok(id !== null);
    return id;
  }
  const open = () => openPageOf(turnInView(stream()), ADDRESS);

  const orders = land("/dashboard/orders");
  assert.deepEqual(open(), { url: ADDRESS, turn: null });

  stream().arm("shop");
  assert.equal(open().url, "/dashboard/orders");
  assert.equal(open().turn?.id, orders);
  assert.equal(turnInView(stream()), turnInView(stream()));

  const products = land("/dashboard/products");
  assert.equal(open().url, "/dashboard/products");
  assert.equal(open().turn?.id, products);

  stream().centreOn(orders);
  assert.equal(open().url, "/dashboard/orders");
  assert.equal(open().turn?.id, orders);

  stream().disarm();
  assert.deepEqual(open(), { url: ADDRESS, turn: null });
});
