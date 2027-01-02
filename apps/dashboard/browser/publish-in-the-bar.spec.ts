import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./dashboard-test.ts";

const SITE = "https://blue-cups.shop.example";

/** The made-up answers of the page opened next are those of this state. */
async function choose(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
}

/** Opens an address of the dashboard, once the browser has taken the page over. */
async function open(page: Page, address: string) {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toBeVisible();
  const bar = page.getByTestId("command-bar");
  /** The one between the first and the last; the glass behind them is none. */
  const middle = bar.locator("> :not([aria-hidden])").nth(1);
  return {
    middle,
    /** The place of the change log and Publish, behind that of the conversation. */
    place: middle.locator("> div").last(),
    button: page.getByTestId("command-bar-publish"),
    website: bar.getByRole("link", { name: "See your website" }),
    messages: page.locator(".alert"),
  };
}

/** Stops the clock of the page before one is opened: from then on the test alone moves it. */
async function stopClock(page: Page) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
}

async function boxOf(part: Locator) {
  const { left, right, height } = await part.evaluate((element) =>
    element.getBoundingClientRect().toJSON(),
  );
  return { left, right, height };
}

test.use({ viewport: { width: 1440, height: 900 } });

test("PBTN-0020 the button stands behind the box and before the way to the site, and leads a publish to its end without loading the page again", async ({
  page,
  baseURL,
}) => {
  await choose(page, "publish-never", baseURL);
  await stopClock(page);
  const { middle, place, button, website, messages } = await open(
    page,
    "/dashboard",
  );
  // The made-up answer on the publish comes by a timer.
  await page.clock.runFor(100);
  await expect(button).toBeEnabled();
  await expect(middle.getByRole("button").last()).toHaveAttribute(
    "data-testid",
    "command-bar-publish",
  );
  const box = await boxOf(button);
  expect(box.left - (await boxOf(place)).left).toBeCloseTo(12, 1);
  expect(box.right).toBeLessThan((await boxOf(website)).left);

  // A page that is loaded again has no such mark.
  await page.evaluate(() => Object.assign(window, { mark: "here" }));
  await button.click();
  await page.clock.runFor(2_500);
  await expect(button).toHaveText("Building…");
  await page.clock.runFor(1_000);
  await expect(button).toHaveText("Deploying…");
  await page.clock.runFor(1_000);
  await expect(button).toHaveText("Publish");
  await expect(button).toBeEnabled();
  await expect(messages).toHaveText([`Storefront published — ${SITE}`]);
  expect(await page.evaluate(() => Reflect.get(window, "mark"))).toBe("here");
});

test("the button stays on every page while a publish runs", async ({
  page,
  baseURL,
}) => {
  await choose(page, "publish-building", baseURL);
  const { button } = await open(page, "/dashboard/samples/first");
  await expect(button).toHaveText("Building…");

  const opened = page.getByRole("article");
  await opened.getByRole("link", { name: "Second page" }).click();
  await expect(opened).toHaveCount(2);
  await expect(page).toHaveURL("/dashboard/samples/second/cups");
  await expect(button).toHaveCount(1);
  await expect(button).toHaveText("Building…");
});

test("PBTN-0026 no address of the dashboard presses the button", async ({
  page,
  baseURL,
}) => {
  await choose(page, "publish-live", baseURL);
  // It stands still from the start, so a publish that begins with the page cannot be over unseen.
  await stopClock(page);
  for (const address of [
    "/dashboard/publish",
    "/dashboard?publish=now",
    "/dashboard#publish",
  ]) {
    const { button, messages } = await open(page, address);
    await page.clock.runFor(100);
    await expect(button, address).toBeEnabled();
    for (let ms = 500; ms <= 5_000; ms += 500) {
      await page.clock.runFor(500);
      const when = `${address} after ${ms} ms`;
      await expect(button, when).toBeEnabled();
      await expect(button, when).toHaveAttribute("data-phase", "running");
      await expect(messages, when).toHaveCount(0);
    }
  }
});

test("for a person who may not publish the bar has no button and keeps no room for it", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await choose(page, "publish-read-only", baseURL);
  const { place, button, website } = await open(page, "/dashboard");
  await expect(website).toHaveAttribute("href", SITE);
  await expect(button).toHaveCount(0);
  await expect(place).toHaveCount(1);
  await expect(place.locator("*")).toHaveCount(0);
  expect((await boxOf(place)).height).toBe(0);
});
