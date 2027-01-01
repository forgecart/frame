import assert from "node:assert/strict";
import { test } from "node:test";

import type { MenuSection } from "../../type/sidebar.types.ts";
import { navLabelFor, navPlaces } from "./stream-heading.ts";

const MENU: readonly MenuSection[] = [
  {
    label: "Shop",
    items: [
      { label: "Home", route: "/dashboard" },
      {
        label: "Orders",
        route: "/dashboard/orders",
        children: [{ label: "Drafts", route: "/dashboard/orders/drafts" }],
      },
    ],
  },
  {
    label: "More",
    items: [
      {
        label: "Content",
        children: [{ label: "Pages", route: "/dashboard/pages" }],
        unlisted: [{ label: "Menus", route: "/dashboard/menus" }],
      },
    ],
  },
];

test("the places are the entries that lead somewhere, those below them and those without a row", () => {
  assert.deepEqual(navPlaces(MENU), [
    { label: "Home", route: "/dashboard" },
    { label: "Orders", route: "/dashboard/orders" },
    { label: "Drafts", route: "/dashboard/orders/drafts" },
    { label: "Pages", route: "/dashboard/pages" },
    { label: "Menus", route: "/dashboard/menus" },
  ]);
});

test("a page is called what the menu calls the nearest place above it", () => {
  const nameOf = (path: string) => navLabelFor(path, navPlaces(MENU));

  assert.equal(nameOf("/dashboard/orders"), "Orders");
  assert.equal(nameOf("/dashboard/orders/7"), "Orders");
  assert.equal(nameOf("/dashboard/orders/drafts"), "Drafts");
  assert.equal(nameOf("/dashboard/orders/drafts/7/edit"), "Drafts");
  assert.equal(nameOf("/dashboard/menus/main"), "Menus");

  // Whole parts of the path: a longer word is another place.
  assert.equal(nameOf("/dashboard/orders/drafts-old"), "Orders");
  assert.equal(nameOf("/dashboard/orders-archive"), null);

  // Home stands above every page and names itself alone.
  assert.equal(nameOf("/dashboard"), "Home");
  assert.equal(nameOf("/dashboard/reports"), null);
  assert.equal(nameOf("/login"), null);
});
