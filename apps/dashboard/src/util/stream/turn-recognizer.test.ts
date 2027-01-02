import assert from "node:assert/strict";
import { test } from "node:test";

import type { PageFile } from "../../page/page-file.ts";
import { recognise } from "./turn-recognizer.ts";

/** The addresses whose component was fetched: no answer may ever need one. */
const loaded: string[] = [];

function pageAt(address: string, more: Partial<PageFile> = {}): PageFile {
  return {
    address,
    title: address,
    load: () => {
      loaded.push(address);
      return Promise.reject(new Error("no page is opened here"));
    },
    ...more,
  };
}

const home = pageAt("/dashboard");
const orders = pageAt("/dashboard/orders");
const order = pageAt("/dashboard/orders/:id");
const newOrder = pageAt("/dashboard/orders/new");
const orderPart = pageAt("/dashboard/orders/:id/:part");
const anyNotes = pageAt("/dashboard/:kind/new/notes");
const orderNotes = pageAt("/dashboard/orders/:id/notes");
const settings = pageAt("/dashboard/settings", { panes: "settings" });
const team = pageAt("/dashboard/settings/team", { under: "settings" });
const stray = pageAt("/dashboard/stray", { under: "nobody" });
const pages = [
  home,
  orders,
  order,
  newOrder,
  orderPart,
  anyNotes,
  orderNotes,
  settings,
  team,
  stray,
  pageAt("/"),
  pageAt("/login"),
  pageAt("/:any"),
];

/** The address of the page that is found, whichever way round the list stands. */
function addressOf(url: string): string | undefined {
  const found = recognise(url, pages)?.page;
  assert.equal(recognise(url, pages.toReversed())?.page, found);
  return found?.address;
}

test("DFRM-0001 an address finds its page: a fixed part counts before one that changes, the longer path before the shorter, and the parts that change come out decoded", () => {
  assert.equal(addressOf("/dashboard/orders/new"), "/dashboard/orders/new");
  assert.equal(addressOf("/dashboard/orders/7"), "/dashboard/orders/:id");
  // The first place where two pages differ decides, not the number of fixed parts.
  assert.equal(
    addressOf("/dashboard/orders/new/notes"),
    "/dashboard/orders/:id/notes",
  );
  assert.equal(
    addressOf("/dashboard/orders/7/lines"),
    "/dashboard/orders/:id/:part",
  );

  assert.equal(addressOf("/dashboard"), "/dashboard");
  assert.equal(addressOf("/dashboard/"), "/dashboard");
  assert.equal(addressOf("/dashboard//orders/?page=2"), "/dashboard/orders");
  assert.equal(recognise("/dashboard/orders/7", [home, orders]), null);

  assert.deepEqual(
    recognise("/dashboard/orders/a%2520b/x%2Fy", pages)?.params,
    {
      id: "a%20b",
      part: "x/y",
    },
  );
  assert.deepEqual(recognise("/dashboard/orders", pages)?.params, {});
});

test("DFRM-0002 an address nobody has, one with a part that cannot be decoded, and one outside /dashboard give no page and no error", () => {
  for (const url of [
    "/dashboard/nobody",
    "/dashboard/orders/7/lines/2",
    "/dashboard/orders/%E0%A4%A",
    "/dashboard/orders/7#%E0%A4%A",
    "/login",
    "/",
    "",
    "/other",
  ])
    assert.equal(addressOf(url), undefined, url);
  assert.deepEqual(loaded, []);
});

test("the query keeps every value of a word, and the fragment is decoded and has no part in the query", () => {
  const url = "/dashboard/orders?tag=a&page=2&tag=b%20c#the%20end?no=1";
  assert.deepEqual(recognise(url, pages), {
    url,
    page: orders,
    params: {},
    query: { tag: ["a", "b c"], page: "2" },
    fragment: "the end?no=1",
    host: null,
  });
  const plain = recognise("/dashboard/orders", pages);
  assert.deepEqual(plain?.query, {});
  assert.equal(plain?.fragment, null);
});

test("a page knows the page it stands in, and is found as well when that one is not there", () => {
  assert.equal(recognise("/dashboard/settings/team", pages)?.host, settings);
  assert.equal(recognise("/dashboard/settings", pages)?.host, null);
  assert.equal(recognise("/dashboard/stray", pages)?.page, stray);
  assert.equal(recognise("/dashboard/stray", pages)?.host, null);
});

test("SETT-0015 the address of a page that opens another one leads there and takes the query along; where no page has that address, it is the page itself", () => {
  const address = "/dashboard/settings/general";
  const opening = pageAt("/dashboard/settings", {
    panes: "settings",
    opens: address,
  });
  const general = pageAt(address, { under: "settings" });
  const asked = "/dashboard/settings?a=1#top";
  const shared = { params: {}, query: { a: "1" }, fragment: "top" };

  assert.deepEqual(recognise(asked, [home, opening, general]), {
    ...shared,
    url: `${address}?a=1#top`,
    page: general,
    host: opening,
  });
  assert.deepEqual(recognise(asked, [home, opening]), {
    ...shared,
    url: asked,
    page: opening,
    host: null,
  });
  // The other page, asked for by its own address, is as it was asked for.
  assert.equal(
    recognise(`${address}?a=1`, [opening, general])?.url,
    `${address}?a=1`,
  );
  assert.deepEqual(loaded, []);
});
