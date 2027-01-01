import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  StreamNavigation,
  StreamState,
  StreamVerdict,
} from "../../type/stream/stream.types.ts";
import { classifyNavigation, landingVerdict } from "./stream-classify.ts";
import { appendPage, freshOn, walkTo } from "./stream-turns.ts";

const SETTINGS = "/dashboard/settings";

function factsOf(url: string) {
  return { family: null, host: url.startsWith(SETTINGS) ? SETTINGS : null };
}

/** The pages `s.1`, `s.2` … in this order, the one with the number `open` being the open one. */
function column(open: number, first: string, ...others: readonly string[]) {
  const state = others.reduce(
    (before, url) => appendPage(before, url, factsOf(url)),
    freshOn("s", "", first, factsOf(first)),
  );
  return walkTo(state, `s.${String(open)}`);
}

/** A press on a link to `url`, unless `more` says otherwise. */
function to(
  url: string,
  more: Partial<StreamNavigation> = {},
): StreamNavigation {
  return {
    url,
    trigger: "imperative",
    replaceUrl: false,
    answer: false,
    restoredTurn: null,
    ...more,
  };
}

/** A step back or forward to an entry with the stamp of a page. */
function stepTo(url: string, restoredTurn: string | null): StreamNavigation {
  return to(url, { trigger: "popstate", restoredTurn });
}

function judges(
  state: StreamState,
  navigation: StreamNavigation,
  verdict: StreamVerdict,
) {
  assert.deepEqual(classifyNavigation(state, navigation), verdict);
}

const APPEND: StreamVerdict = { kind: "append" };
const IN_PLACE: StreamVerdict = { kind: "in-place" };
const walk = (turnId: string): StreamVerdict => ({ kind: "walk", turnId });

test("a new address is judged by the first rule that fits", () => {
  const three = column(1, "/orders", "/products", "/customers");

  // 1. The page replaces its own address. Else: an answer's new page, a walk to the newest, a new page.
  const replaceUrl = true;
  judges(three, to("/orders/7", { replaceUrl, answer: true }), IN_PLACE);
  judges(three, to("/customers", { replaceUrl }), IN_PLACE);
  judges(three, to("/orders/7", { replaceUrl }), IN_PLACE);

  // 2. An answer opened it. Else: the open page takes it, a walk to the newest.
  judges(three, to("/orders", { answer: true }), APPEND);
  judges(three, to("/customers", { answer: true }), APPEND);

  // 3. A step to a stamp, here of two pages with one address. Else: the open page takes it, a new page.
  const same = column(3, "/orders", "/products", "/orders");
  judges(same, stepTo("/orders", "s.1"), walk("s.1"));
  judges(three, stepTo("/orders/7", "s.1"), IN_PLACE);

  // 4. The path of the open page, or one below its host. Else: a walk to the newest.
  const older = column(1, "/orders", "/products", "/orders");
  judges(older, to("/orders?page=2#top"), IN_PLACE);
  const settings = column(1, `${SETTINGS}/tax`, "/orders", `${SETTINGS}/team`);
  judges(settings, to(`${SETTINGS}/team`), IN_PLACE);

  // 5. The path of the newest page. Else: a new page.
  judges(three, to("/customers?page=2"), walk("s.3"));

  // 6. Everything else, also the address of a page that is neither open nor the newest.
  judges(three, to("/products"), APPEND);
  judges(three, to("/orders-archive"), APPEND);
});

test("a stamp whose page has gone is judged by the address alone", () => {
  const two = column(1, "/orders", "/products");
  judges(two, stepTo("/orders", "s.9"), IN_PLACE);
  judges(two, stepTo("/products", "s.9"), walk("s.2"));
  judges(two, stepTo("/customers", "s.9"), APPEND);
});

test("an address without a page adds none", () => {
  const facts = { ...factsOf("/"), frame: "turn" } as const;
  for (const verdict of [APPEND, IN_PLACE, walk("s.1")]) {
    assert.deepEqual(landingVerdict(verdict, { ...facts, hasPage: false }), {
      kind: "none",
    });
    assert.equal(landingVerdict(verdict, { ...facts, hasPage: true }), verdict);
  }
});
