import assert from "node:assert/strict";
import { test } from "node:test";

import { fileInWords } from "./stream-file-words.ts";

const OF_THE_SITE = [
  ["apps/storefront/src/app/page.tsx", "the Home page"],
  ["apps/storefront/src/app/about/page.tsx", "the About page"],
  [
    "apps/storefront/src/app/(custom)/size-chart/page.tsx",
    "the Size chart page",
  ],
  ["apps/storefront/src/app/[locale]/about/page.tsx", "the About page"],
  ["apps/storefront/src/app/[locale]/page.tsx", "the Home page"],
  ["apps/storefront/src/app/products/[slug]/page.tsx", "the product pages"],
  [
    "apps/storefront/src/app/[locale]/products/[slug]/page.tsx",
    "the product pages",
  ],
  ["apps/storefront/src/app/pages/[slug]/page.tsx", "your own pages"],
  ["apps/storefront/src/components/HeroSection.tsx", "the hero section"],
  ["packages/ui/src/atom/busy-button/index.ts", "the busy button"],
  ["apps/storefront/src/theme.css", "the styles"],
  ["./apps/storefront/src/app/about/page.tsx", "the About page"],
] as const;

const OF_THE_DASHBOARD = [
  // The file that says where a page stands.
  ["src/organism/orders/page.ts", "the page Orders"],
  ["src/custom/sales/returns/page.ts", "the page Returns"],
  // The file that draws it.
  ["src/custom/seo-report/seo-report.tsx", "the page SEO report"],
  ["src/custom/reports/reports.tsx", "the page Reports"],
  ["src/organism/orders/orders.tsx", "the page Orders"],
  // The styles, also where they are named like a page.
  ["src/organism/orders/orders.module.css", "the styles"],
  ["src/organism/orders/orders.css", "the styles"],
  ["src/custom/reports/page.css", "the styles"],
  // Another part.
  ["src/atom/stat-tile/stat-tile.tsx", "the stat tile"],
  ["src/atom/stat-tile/index.ts", "the stat tile"],
  ["src/organism/orders/order-table/order-table.tsx", "the order table"],
  ["src/custom/sales/returns/returns.tsx", "the returns"],
  // Everything else, and a `page` that stands in no folder of a page.
  ["package.json", "a file"],
  ["src/app/dashboard/[[...page]]/page.tsx", "a file"],
  ["src/organism/orders/order-table/page.ts", "a file"],
  ["src/custom/page.ts", "a file"],
  ["src/custom/README.md", "a file"],
  ["src/custom/reports/page.json", "a file"],
  ["LICENSE", "a file"],
  ["src/atom/-/-.ts", "a file"],
] as const;

test("CPNL-0132 a page is called by its address, a part by its own name and a style sheet the styles, and never by a path", () => {
  for (const [path, words] of OF_THE_SITE)
    assert.equal(fileInWords(path), words, path);
});

test("a file of the dashboard says that it belongs there", () => {
  for (const [path, words] of OF_THE_DASHBOARD)
    for (const start of ["apps/dashboard/", "./apps/dashboard/"])
      assert.equal(
        fileInWords(`${start}${path}`),
        `${words} of your dashboard`,
        `${start}${path}`,
      );
});

test("what is no page, no part and no style sheet has no words, and no words hold a path", () => {
  for (const path of [
    "apps/storefront/public/hero.png",
    "package.json",
    "README.md",
    "LICENSE",
    "",
    7,
    undefined,
  ])
    assert.equal(fileInWords(path), null, String(path));

  for (const path of [
    ...OF_THE_SITE.map(([file]) => file),
    ...OF_THE_DASHBOARD.map(([file]) => `apps/dashboard/${file}`),
  ])
    assert.doesNotMatch(fileInWords(path) ?? "", /\//, path);
});
