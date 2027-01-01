import assert from "node:assert/strict";
import { test } from "node:test";

import { NO_CHAT_CONTEXT } from "../type/chat-context.types.ts";
import type {
  StreamNavigation,
  StreamPageFacts,
  StreamPageTurn,
} from "../type/stream/stream.types.ts";
import { createStreamStore } from "./stream.service.ts";

const SETTINGS = "/dashboard/settings";

/** The conversation of one window, and what a person does to it. */
function openWindow(scope = "shop") {
  const store = createStreamStore();
  const stream = store.getState;

  /** A page lands. Gives the id of the page that is the address then. */
  function land(
    url: string,
    more: Partial<StreamNavigation> = {},
    facts: Partial<StreamPageFacts> = {},
    within = scope,
  ): string {
    const verdict = stream().verdictFor({
      url,
      trigger: "imperative",
      replaceUrl: false,
      answer: false,
      restoredTurn: null,
      ...more,
    });
    const address = stream().land({
      verdict,
      url,
      facts: {
        hasPage: true,
        frame: "turn",
        family: null,
        host: null,
        ...facts,
      },
      scope: within,
      wroteLocation: true,
    });
    assert.ok(address !== null);
    assert.equal(address, stream().address);
    return address;
  }

  return {
    stream,
    land,
    /** A step back or forward to an entry with this stamp. */
    step: (url: string, restoredTurn: string) =>
      land(url, { trigger: "popstate", restoredTurn }),
    ids: () => stream().entries.map(({ id }) => id),
    page(id: string): StreamPageTurn {
      const page = stream().pageOf(id);
      assert.ok(page !== null);
      return page;
    },
    /** The latest move of the column, without its number. */
    arrival() {
      const { arrival } = stream();
      assert.ok(arrival !== null);
      const { turnId, kind, enter } = arrival;
      return { turnId, kind, enter };
    },
  };
}

function said(entryId: string) {
  return {
    entryId,
    text: "hi",
    attachments: [],
    context: NO_CHAT_CONTEXT,
    at: 1,
  };
}

test("DFRM-0018 a new address is a new turn at the foot and becomes the address turn; the one before stays where it is", () => {
  const { stream, land, ids, page } = openWindow();
  const orders = land("/orders");
  assert.deepEqual(ids(), [orders]);

  const products = land("/products");
  assert.notEqual(products, orders);
  assert.deepEqual(ids(), [orders, products]);
  assert.equal(stream().address, products);
  assert.equal(page(orders).url, "/orders");
  assert.equal(page(products).url, "/products");
});

test("DFRM-0019 the page that is open, asked for again, stays one turn; the newest page, asked for from an older one, is gone to and not opened twice", () => {
  const { stream, land, step, ids } = openWindow();
  const orders = land("/orders");
  const products = land("/products");
  assert.equal(land("/products"), products);
  assert.deepEqual(ids(), [orders, products]);

  assert.equal(step("/orders", orders), orders);
  assert.equal(stream().mounted, orders);
  assert.equal(land("/products"), products);
  assert.equal(stream().mounted, products);
  assert.deepEqual(ids(), [orders, products]);
});

test("DFRM-0020 Back and Forward go to the turn of the stamp, also when two turns show the same address; a stamp whose turn has gone opens the page anew", () => {
  const { land, step, ids, page } = openWindow();
  const first = land("/orders");
  const products = land("/products");
  const second = land("/orders");
  assert.notEqual(second, first);

  assert.equal(step("/orders", first), first);
  assert.equal(step("/orders", second), second);
  assert.equal(step("/products", products), products);
  assert.deepEqual(ids(), [first, products, second]);

  const anew = step("/customers", "gone.1");
  assert.deepEqual(ids(), [first, products, second, anew]);
  assert.equal(page(anew).url, "/customers");
});

test("DFRM-0021 a change of the own query keeps the turn, and another pane of the same host keeps it too", () => {
  const { land, ids, page } = openWindow();
  const orders = land("/orders");
  assert.equal(land("/orders?page=2"), orders);
  assert.equal(page(orders).url, "/orders?page=2");

  const settings = land(`${SETTINGS}/tax`, {}, { host: SETTINGS });
  assert.equal(land(`${SETTINGS}/team`, {}, { host: SETTINGS }), settings);
  assert.equal(page(settings).url, `${SETTINGS}/team`);
  assert.equal(page(settings).draw, 0);
  assert.deepEqual(ids(), [orders, settings]);
});

test("DFRM-0024 of two pages of one family the one that holds something typed is drawn and the other says for which it waits; choosing the other lets go of what was typed", () => {
  for (const typeInto of ["hold", "touch"] as const) {
    const { stream, land, page } = openWindow();
    const typed = land("/orders/1", {}, { family: "order" });
    const other = land("/orders/2", {}, { family: "order" });
    assert.equal(stream().liveness.get(typed), "unmounted");
    assert.equal(stream().liveness.get(other), "live");

    stream()[typeInto](typed, true);
    assert.equal(stream().holding, typeInto === "hold");
    assert.equal(stream().liveness.get(typed), "live");
    assert.equal(stream().liveness.get(other), "unmounted");
    assert.equal(stream().holderOf(page(other)), page(typed));
    assert.equal(stream().holderOf(page(typed)), null);

    stream().drawInstead(other);
    assert.equal(stream().liveness.get(typed), "unmounted");
    assert.equal(stream().liveness.get(other), "live");
    assert.equal(stream().centre, other);
    assert.equal(stream().holderOf(page(other)), null);
    assert.equal(stream().holding, false);
    assert.deepEqual(stream().state.held, []);
    assert.deepEqual(stream().state.touched, []);
  }
});

test("a new page is announced with its motion, an older one without, and each line of the conversation is announced", () => {
  const { stream, land, step, ids, arrival } = openWindow();
  const orders = land("/orders");
  assert.deepEqual(arrival(), {
    turnId: orders,
    kind: "restore",
    enter: false,
  });
  const products = land("/products");
  assert.deepEqual(arrival(), { turnId: products, kind: "page", enter: true });
  step("/orders", orders);
  assert.deepEqual(arrival(), { turnId: orders, kind: "page", enter: false });

  stream().say(said("u1"), "end");
  assert.deepEqual(arrival(), {
    turnId: ids().at(-1),
    kind: "end",
    enter: false,
  });
  stream().answer({ kind: "text", entryId: "a1", text: "hello" }, 2);
  assert.deepEqual(arrival(), {
    turnId: ids().at(-1),
    kind: "reply",
    enter: false,
  });
  assert.equal(ids().length, 4);
});

test("an address without a page is no turn, and the next page comes to the end", () => {
  const { stream, land, ids } = openWindow();
  const orders = land("/orders");
  const bare = stream().land({
    verdict: { kind: "none" },
    url: "/",
    facts: { hasPage: false, frame: "turn", family: null, host: null },
    scope: "shop",
    wroteLocation: true,
  });
  assert.equal(bare, null);
  assert.equal(stream().address, null);
  assert.deepEqual(ids(), [orders]);

  const products = land("/products");
  assert.deepEqual(ids(), [orders, products]);
});

test("the list goes on in the next frame of the same shop without what was typed, and begins anew in another shop or after it was forgotten", () => {
  const { stream, land, ids } = openWindow();
  stream().arm("shop");
  const orders = land("/orders");
  stream().hold(orders, true);

  stream().disarm();
  assert.equal(stream().armed, false);
  assert.deepEqual(ids(), []);
  stream().arm("shop");
  assert.deepEqual(ids(), [orders]);
  assert.equal(stream().holding, false);

  const elsewhere = land("/orders", {}, {}, "another shop");
  assert.notEqual(elsewhere, orders);
  assert.deepEqual(ids(), [elsewhere]);

  stream().disarm();
  stream().forget();
  stream().arm("another shop");
  assert.deepEqual(ids(), []);
});

test("before all pages go each is asked in turn, the one that holds something is gone to, and the first no ends it", async () => {
  const { stream, land, arrival } = openWindow();
  const orders = land("/orders");
  const products = land("/products");
  const customers = land("/customers");
  const asked: [string, string | null][] = [];
  let answer = false;
  for (const id of [orders, products, customers])
    stream().guardLeave(id, async () => {
      asked.push([id, stream().asking]);
      return id !== products || answer;
    });
  stream().hold(products, true);

  assert.equal(await stream().confirmLeaveAll(), false);
  assert.deepEqual(asked, [
    [orders, null],
    [products, products],
  ]);
  assert.equal(stream().asking, null);
  assert.deepEqual(arrival(), {
    turnId: products,
    kind: "scroll",
    enter: false,
  });

  answer = true;
  assert.equal(await stream().confirmLeaveAll(), true);
  assert.equal(asked.length, 5);
});

test("the open page alone is asked before another takes its place, and after a yes it holds nothing", async () => {
  const { stream, land } = openWindow();
  const orders = land("/orders");
  let asked = 0;
  let answer = false;
  const withdraw = stream().guardLeave(orders, async () => {
    asked += 1;
    return answer;
  });
  assert.equal(await stream().confirmLeavePage(), true);
  assert.equal(asked, 0);

  stream().hold(orders, true);
  assert.equal(await stream().confirmLeavePage(), false);
  assert.equal(stream().holding, true);
  answer = true;
  assert.equal(await stream().confirmLeavePage(), true);
  assert.equal(stream().holding, false);
  assert.equal(asked, 2);

  stream().hold(orders, true);
  withdraw();
  assert.equal(stream().holding, false);
});

test("what is worked out from the list is the same at each reading until the list changes, and two windows share nothing", () => {
  const here = openWindow();
  const there = openWindow();
  const orders = here.land("/orders");
  const { entries, liveness, holders } = here.stream();
  here.stream().setNavigating(true);
  here.stream().centreOn(orders);
  assert.equal(here.stream().entries, entries);
  assert.equal(here.stream().liveness, liveness);
  assert.equal(here.stream().holders, holders);
  assert.deepEqual(there.ids(), []);
});
