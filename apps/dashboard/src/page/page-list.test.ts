import assert from "node:assert/strict";
import { test } from "node:test";

import type { PageFile } from "./page-file.ts";
import { pageListOf } from "./page-list.ts";

function pageAt(address: string): PageFile {
  return {
    address,
    title: address,
    load: () => Promise.reject(new Error("no page is opened here")),
  };
}

test("every page that was found is in the list", () => {
  const home = pageAt("/dashboard");
  const own = pageAt("/dashboard/reports");
  assert.deepEqual(
    pageListOf({
      "../custom/reports/page.ts": own,
      "../organism/home/page.ts": home,
    }),
    [own, home],
  );
});

test("DFRM-0036 two pages with one address are refused, and both files are named", () => {
  assert.throws(
    () =>
      pageListOf({
        "../custom/start/page.ts": pageAt("/dashboard"),
        "../organism/home/page.ts": pageAt("/dashboard"),
      }),
    {
      message:
        "Two pages have the address /dashboard: src/custom/start/page.ts and src/organism/home/page.ts. Give one of them another address.",
    },
  );
});

test("two addresses that differ only in the name of a changing part are one", () => {
  assert.throws(
    () =>
      pageListOf({
        "../custom/one/page.ts": pageAt("/dashboard/orders/:id"),
        "../custom/two/page.ts": pageAt("/dashboard/orders/:code"),
      }),
    /src\/custom\/one\/page\.ts and src\/custom\/two\/page\.ts/,
  );
});

test("a fixed part and a changing part in one place are two addresses", () => {
  assert.equal(
    pageListOf({
      "../custom/new/page.ts": pageAt("/dashboard/orders/new"),
      "../custom/one/page.ts": pageAt("/dashboard/orders/:id"),
    }).length,
    2,
  );
});
