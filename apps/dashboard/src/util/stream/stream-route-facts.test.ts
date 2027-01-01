import assert from "node:assert/strict";
import { test } from "node:test";

import type { PageFile } from "../../page/page-file.ts";
import type { StreamPageFacts } from "../../type/stream/stream.types.ts";
import { pageFactsOf } from "./stream-route-facts.ts";
import { recognise } from "./turn-recognizer.ts";

function pageAt(address: string, more: Partial<PageFile> = {}): PageFile {
  return {
    address,
    title: address,
    load: () => Promise.reject(new Error("no page is opened here")),
    ...more,
  };
}

const pages = [
  pageAt("/dashboard"),
  pageAt("/dashboard/orders", { family: "orders" }),
  pageAt("/dashboard/settings", { panes: "settings", family: "settings" }),
  pageAt("/dashboard/settings/team", { under: "settings" }),
  pageAt("/dashboard/settings/taxes", { under: "settings", family: "taxes" }),
  pageAt("/dashboard/shops/:shop", { panes: "shop" }),
  pageAt("/dashboard/shops/:shop/hours", { under: "shop" }),
];

function factsOf(url: string): StreamPageFacts {
  return pageFactsOf(recognise(url, pages));
}

test("DFRM-0003 a page below the settings names the settings as its host, and two of them have the same host", () => {
  assert.deepEqual(factsOf("/dashboard/settings/team?tab=1"), {
    hasPage: true,
    frame: "turn",
    family: "settings",
    host: "/dashboard/settings",
  });
  assert.deepEqual(factsOf("/dashboard/settings/taxes"), {
    hasPage: true,
    frame: "turn",
    family: "taxes",
    host: "/dashboard/settings",
  });
  assert.deepEqual(factsOf("/dashboard/settings"), {
    hasPage: true,
    frame: "turn",
    family: "settings",
    host: null,
  });
});

test("the host is a piece of the asked path, as it stands there", () => {
  assert.equal(
    factsOf("/dashboard/shops/a%20b/hours#today").host,
    "/dashboard/shops/a%20b",
  );
});

test("a page that stands alone has no host, and no family unless it names one; no page has neither", () => {
  assert.deepEqual(factsOf("/dashboard"), {
    hasPage: true,
    frame: "turn",
    family: null,
    host: null,
  });
  assert.equal(factsOf("/dashboard/orders").family, "orders");
  assert.deepEqual(factsOf("/dashboard/nobody"), {
    hasPage: false,
    frame: "turn",
    family: null,
    host: null,
  });
});
