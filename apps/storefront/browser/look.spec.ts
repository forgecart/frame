import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const APPS = join(import.meta.dirname, "../..");

/** The ground of the two themes, as the browser says its colour. */
const LIGHT = "rgb(233, 235, 239)";
const DARK = "rgb(8, 9, 12)";

function ground(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

test("SFPG-0010 the ground of the page is the light one on a light machine and the dark one on a dark one, turns when the machine does, and the page carries no attribute and no script for it", async ({
  browser,
  page,
  request,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await ground(page)).toBe(LIGHT);

  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => ground(page)).toBe(DARK);
  expect(
    await page.evaluate(() => document.documentElement.getAttributeNames()),
  ).toEqual(["lang"]);

  for (const [colorScheme, painted] of [
    ["light", LIGHT],
    ["dark", DARK],
  ] as const) {
    const still = await browser.newPage({
      colorScheme,
      javaScriptEnabled: false,
    });
    try {
      await still.goto("/");
      expect(await ground(still)).toBe(painted);
    } finally {
      await still.close();
    }
  }

  const html = await (await request.get("/")).text();
  expect(html.match(/<html[^>]*>/)?.[0]).toBe('<html lang="en">');
});

test("SFPG-0011 the sheet of the page reads the shop's theme.css last, and its own one rule stands in a layer, so a rule of the shop counts over the look", async ({
  page,
}) => {
  const sheet = await readFile(
    join(APPS, "storefront/src/app/globals.css"),
    "utf8",
  );
  expect(
    [...sheet.matchAll(/^@import "([^"]+)"/gm)].map(([, path]) => path).at(-1),
  ).toBe("../theme.css");

  await page.goto("/");
  // The layers around each rule that holds the page at a swipe to the side.
  expect(
    await page.evaluate(() => {
      const found: string[][] = [];
      const look = (rules: CSSRuleList, layers: string[]) => {
        for (const rule of rules) {
          if (
            rule instanceof CSSStyleRule &&
            rule.style.overscrollBehaviorX === "none"
          ) {
            found.push(layers);
          }
          if (rule instanceof CSSLayerBlockRule) {
            look(rule.cssRules, [...layers, rule.name]);
          } else if (
            rule instanceof CSSGroupingRule ||
            rule instanceof CSSStyleRule
          ) {
            look(rule.cssRules, layers);
          }
        }
      };
      for (const { cssRules } of document.styleSheets) look(cssRules, []);
      return found;
    }),
  ).toEqual([["base"]]);

  await page.addStyleTag({
    content: ":root { --color-base-200: rgb(250, 240, 230) }",
  });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    expect(await ground(page), colorScheme).toBe("rgb(250, 240, 230)");
  }
});

test("SFPG-0012 what a visitor loads as a style holds the classes of the storefront's own page and none of the dashboard's menu, bar and column", async ({
  page,
  request,
}) => {
  const layout = await readFile(
    join(APPS, "dashboard/src/styles/pages/layout.css"),
    "utf8",
  );
  const foreign = new Set(
    [...layout.matchAll(/\.(fc-[\w-]+)/g)].map(([, name]) => name),
  );
  expect(foreign.size).toBeGreaterThanOrEqual(30);

  await page.goto("/");
  const addresses = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) =>
      links.map((link) => (link as HTMLLinkElement).href),
    );
  expect(addresses.length).toBeGreaterThan(0);
  const sheets = await Promise.all(
    addresses.map(async (address) => {
      const answer = await request.get(address);
      expect(answer.ok(), address).toBe(true);
      return answer.text();
    }),
  );
  const loaded = new Set(
    [...sheets.join("\n").matchAll(/\.([a-z][\w-]*)/g)].map(([, name]) => name),
  );
  expect([...foreign].filter((name) => loaded.has(name))).toEqual([]);
  for (const name of ["hero", "footer", "rounded-box"]) {
    expect(loaded.has(name), name).toBe(true);
  }
});

test("SFPG-0013 the typeface comes from the server of the page, and no other host is asked", async ({
  page,
  baseURL,
}) => {
  const asked: URL[] = [];
  page.on("request", (request) => asked.push(new URL(request.url())));
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  expect(
    await page.evaluate(() =>
      [...document.fonts]
        .filter(({ status }) => status === "loaded")
        .map(({ family }) => family),
    ),
  ).toContain("Inter Variable");
  expect(asked.some(({ pathname }) => pathname.endsWith(".woff2"))).toBe(true);
  for (const { origin } of asked) expect(origin).toBe(baseURL);
});
