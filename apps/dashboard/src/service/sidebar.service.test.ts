import assert from "node:assert/strict";
import { test } from "node:test";

import { COVERS_ALL } from "@frame/data/service/permission.service.ts";

import { page as home } from "../organism/home/page.ts";
import type { PageFile, PageMenu } from "../page/page-file.ts";
import type { MenuSection } from "../type/sidebar.types.ts";
import { menuOf, settingsBandsOf } from "./sidebar.service.ts";

function pageAt(address: string, more: Partial<PageFile> = {}): PageFile {
  return {
    address,
    title: address,
    load: () => Promise.reject(new Error("no page is opened here")),
    ...more,
  };
}

/** A page with a row, in the section without a heading where `menu` names none. */
function rowAt(
  address: string,
  label: string,
  menu: Partial<PageMenu> = {},
  more: Partial<PageFile> = {},
): PageFile {
  return pageAt(address, {
    menu: { section: "", label, icon: "lucide--box", place: 1, ...menu },
    ...more,
  });
}

/** The menu by its names alone: each section with its rows, and each row with those below it. */
function namesIn(sections: readonly MenuSection[]) {
  return sections.map(({ label, items }) => [
    label,
    items.map((item) => [
      item.label,
      (item.children ?? []).map((child) => child.label),
    ]),
  ]);
}

test("DFRM-0037 a page file with a row puts it into its section at its place, and one with an address in below stands under the row of that address", () => {
  const products = "/dashboard/products";
  const pages = [
    rowAt("/dashboard/plugins", "Plugins", {
      section: "Build your store",
      place: 3,
    }),
    rowAt("/dashboard/emails", "Emails", { section: "Content", place: 0 }),
    rowAt("/dashboard/stock", "Stock", { place: 2, below: products }),
    rowAt(products, "Products", { place: 2 }),
    rowAt("/dashboard/subscriptions", "Subscriptions", {
      place: 1,
      below: products,
    }),
    rowAt("/dashboard/orders", "Orders", { place: 2 }),
    pageAt("/dashboard/orders/:id"),
    rowAt(
      "/dashboard/settings/general",
      "General",
      { section: "store" },
      { under: "settings" },
    ),
    home,
  ];

  const menu = menuOf(pages, []);
  assert.deepEqual(namesIn(menu), [
    [
      "",
      [
        ["Home", []],
        ["Orders", []],
        ["Products", ["Subscriptions", "Stock"]],
      ],
    ],
    ["Content", [["Emails", []]]],
    ["Build your store", [["Plugins", []]]],
  ]);
  assert.deepEqual(menuOf(pages.toReversed(), []), menu);

  assert.deepEqual(menuOf([home], []), [
    {
      label: "",
      items: [{ label: "Home", icon: "lucide--house", route: "/dashboard" }],
    },
  ]);
});

test("sections whose first rows have one place stand in the order of their headings", () => {
  const pages = [
    rowAt("/dashboard/taxes", "Taxes", { section: "Money", place: 1 }),
    rowAt("/dashboard/blog", "Blog", { section: "Content", place: 1 }),
    rowAt("/dashboard/emails", "Emails", { section: "Content", place: 4 }),
  ];
  const names = [
    [
      "Content",
      [
        ["Blog", []],
        ["Emails", []],
      ],
    ],
    ["Money", [["Taxes", []]]],
  ];
  assert.deepEqual(namesIn(menuOf(pages, [])), names);
  assert.deepEqual(namesIn(menuOf(pages.toReversed(), [])), names);
});

test("the sections stand in the same order for a person who does not see the first row of one", () => {
  const pages = [
    rowAt(
      "/dashboard/taxes",
      "Taxes",
      { section: "Money", place: 1 },
      { needs: "taxes" },
    ),
    rowAt("/dashboard/payouts", "Payouts", { section: "Money", place: 3 }),
    rowAt("/dashboard/blog", "Blog", { section: "Content", place: 2 }),
  ];
  assert.deepEqual(namesIn(menuOf(pages, [])), [
    ["Money", [["Payouts", []]]],
    ["Content", [["Blog", []]]],
  ]);
});

test("a row that cannot stand below another one stands by itself", () => {
  const pages = [
    rowAt("/dashboard/lost", "Lost", {
      section: "Shop",
      place: 1,
      below: "/dashboard/nobody",
    }),
    rowAt("/dashboard/products", "Products", { section: "Shop", place: 2 }),
    rowAt("/dashboard/stock", "Stock", {
      section: "Shop",
      below: "/dashboard/products",
    }),
    rowAt("/dashboard/places", "Places", {
      section: "Shop",
      place: 3,
      below: "/dashboard/stock",
    }),
    rowAt("/dashboard/one", "One", {
      section: "Pair",
      place: 4,
      below: "/dashboard/two",
    }),
    rowAt("/dashboard/two", "Two", {
      section: "Pair",
      place: 5,
      below: "/dashboard/one",
    }),
  ];
  assert.deepEqual(namesIn(menuOf(pages, [])), [
    [
      "Shop",
      [
        ["Lost", []],
        ["Products", ["Stock"]],
        ["Places", []],
      ],
    ],
    [
      "Pair",
      [
        ["One", []],
        ["Two", []],
      ],
    ],
  ]);
});

test("DFRM-0035 a group whose own page is closed to a person is not in the menu, and none of its rows is", () => {
  const pages = [
    rowAt("/dashboard/products", "Products", {}, { needs: "goods" }),
    rowAt("/dashboard/stock", "Stock", { below: "/dashboard/products" }),
  ];
  assert.deepEqual(menuOf(pages, []), []);
  assert.deepEqual(namesIn(menuOf(pages, ["goods"])), [
    ["", [["Products", ["Stock"]]]],
  ]);
  assert.deepEqual(menuOf([], []), []);
});

test("DFRM-0038 a person without the right for a page does not see its row, and a section whose last row goes is gone too", () => {
  const pages = [
    rowAt("/dashboard/products", "Products"),
    rowAt(
      "/dashboard/stock",
      "Stock",
      { below: "/dashboard/products" },
      { needs: "stock" },
    ),
    rowAt(
      "/dashboard/orders",
      "Orders",
      { section: "Sales" },
      { needs: "orders" },
    ),
  ];
  const without = menuOf(pages, []);
  assert.deepEqual(namesIn(without), [["", [["Products", []]]]]);
  assert.equal(without[0].items[0].children, undefined);

  assert.deepEqual(namesIn(menuOf(pages, ["orders"])), [
    ["", [["Products", []]]],
    ["Sales", [["Orders", []]]],
  ]);
  assert.deepEqual(namesIn(menuOf(pages, [COVERS_ALL])), [
    ["", [["Products", ["Stock"]]]],
    ["Sales", [["Orders", []]]],
  ]);
});

/** A page of the settings, in the band that `section` names. */
function settingAt(
  word: string,
  label: string,
  section: string,
  place: number,
  more: Partial<PageFile> = {},
): PageFile {
  return rowAt(
    `/dashboard/settings/${word}`,
    label,
    { section, place, icon: `lucide--${word}` },
    { under: "settings", ...more },
  );
}

test("SETT-0001 the page files below the settings make the bands with their entries in order, each with its label, its icon and its whole address", () => {
  const domains = settingAt("domains", "Domains", "store", 110);
  const general = settingAt("general", "General", "store", 10);
  const profile = settingAt("profile", "My profile", "account", 10);
  const pages = [domains, general, profile, home];

  const store = {
    scope: "store",
    label: "Store",
    caption: "This store's configuration",
    icon: "lucide--store",
    groups: [
      {
        title: "",
        items: [
          {
            label: "General",
            icon: "lucide--general",
            link: "/dashboard/settings/general",
          },
          {
            label: "Domains",
            icon: "lucide--domains",
            link: "/dashboard/settings/domains",
          },
        ],
      },
    ],
  };
  const account = {
    scope: "account",
    label: "Account",
    caption: "Your personal settings, across all stores",
    icon: "lucide--user",
    groups: [
      {
        title: "",
        items: [
          {
            label: "My profile",
            icon: "lucide--profile",
            link: "/dashboard/settings/profile",
          },
        ],
      },
    ],
  };
  assert.deepEqual(settingsBandsOf(pages), [store, account]);
  assert.deepEqual(settingsBandsOf([domains, general, home]), [store]);
  assert.deepEqual(namesIn(menuOf(pages, [])), [["", [["Home", []]]]]);

  // At one place the label decides, and the right that a page needs goes with its entry.
  const tax = settingAt("tax", "Tax", "store", 10, { needs: "tax" });
  const logs = settingAt("logs", "Logs", "store", 10);
  const unlisted = pageAt("/dashboard/settings/tax/:id", { under: "settings" });
  assert.deepEqual(
    settingsBandsOf([tax, unlisted, logs, general])[0].groups[0].items.map(
      ({ label, permission }) => [label, permission],
    ),
    [
      ["General", undefined],
      ["Logs", undefined],
      ["Tax", "tax"],
    ],
  );
});

test("SETT-0004 a page whose section names a band that does not exist is refused, and the text holds the address of that page", () => {
  assert.throws(
    () =>
      settingsBandsOf([
        settingAt("general", "General", "store", 10),
        settingAt("example", "Example", "shop", 20),
      ]),
    {
      message:
        'The page /dashboard/settings/example names the section "shop". A page of the settings stands in "store" or "account".',
    },
  );
});
