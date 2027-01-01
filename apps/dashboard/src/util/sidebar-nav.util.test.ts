import assert from "node:assert/strict";
import { test } from "node:test";

import {
  HOME_ENTRY,
  type MenuItem,
  type MenuSection,
} from "../type/sidebar.types.ts";
import {
  isRouteActive,
  openEntryOf,
  withOwnState,
} from "./sidebar-nav.util.ts";

const orders: MenuItem = { label: "Orders", route: "/dashboard/orders" };
const returns: MenuItem = {
  label: "Returns",
  route: "/dashboard/orders/returns",
};
const drafts: MenuItem = {
  label: "Drafts",
  route: "/dashboard/orders",
  query: { state: "draft" },
};
const sales: MenuItem = {
  label: "Sales",
  children: [orders, returns, drafts],
  unlisted: [{ label: "Import", route: "/dashboard/import" }],
};
const reports: MenuItem = {
  label: "Reports",
  route: "/dashboard/reports",
  activeUnder: ["/dashboard/charts"],
};
const sections: MenuSection[] = [
  { label: "", items: [HOME_ENTRY] },
  { label: "Shop", items: [sales, reports] },
];

/** The row that is marked; `undefined` when the page belongs to no entry. */
function rowOf(url: string): MenuItem | null | undefined {
  return openEntryOf(url, sections)?.row;
}

test("DFRM-0005 the row of the open page is the nearest one above it, by whole parts of the path; Home is marked on its own page alone", () => {
  assert.equal(rowOf("/dashboard/orders/7"), orders);
  assert.equal(rowOf("/dashboard/orders/returns/7?page=2"), returns);
  assert.equal(openEntryOf("/dashboard/orders-old", sections), null);

  assert.equal(rowOf("/dashboard"), HOME_ENTRY);
  assert.equal(rowOf("/dashboard?tab=1#top"), HOME_ENTRY);
  assert.equal(openEntryOf("/dashboard/nobody", sections), null);

  assert.equal(isRouteActive("/dashboard/orders/7", "/dashboard/orders"), true);
  assert.equal(
    isRouteActive("/dashboard/orders-old", "/dashboard/orders"),
    false,
  );
  assert.equal(isRouteActive("/dashboard/orders", "/dashboard"), false);
  assert.equal(isRouteActive("/dashboard", undefined), false);
});

test("of two rows with one path, the one whose query the address has is marked", () => {
  assert.equal(rowOf("/dashboard/orders?state=draft&page=2"), drafts);
  assert.equal(rowOf("/dashboard/orders?state=open"), orders);
});

test("an entry stands for the pages that belong to it without a row", () => {
  assert.deepEqual(openEntryOf("/dashboard/import", sections)?.item, sales);
  assert.equal(rowOf("/dashboard/import"), null);
  assert.equal(rowOf("/dashboard/charts/7"), reports);
});

test("whoever writes into a menu of their own leaves the shared one as it was", () => {
  const own = withOwnState(sections);
  const row = own[1].items[0].children?.[0];
  assert.equal(row?.label, "Orders");
  if (row) row.badge = { text: "3", class: "badge" };
  own[0].items[0].label = "Start";
  assert.equal(orders.badge, undefined);
  assert.equal(HOME_ENTRY.label, "Home");
});
