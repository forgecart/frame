import { expect, test, type Browser, type Page } from "@playwright/test";

const SITE = "https://blue-cups.shop.example";
const PREVIEW = "https://preview.blue-cups.shop.example";

/** What the tests look at on an open page. */
function partsOf(page: Page) {
  return {
    page,
    button: page.getByTestId("command-bar-publish"),
    link: page.getByTestId("command-bar-website"),
    messages: page.locator(".alert"),
  };
}

/** Opens a state of the sheet that stands still. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/command-bar-publish/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return partsOf(page);
}

/**
 * Opens the button in this state of the sample data, in a browser of its own, and reads the shop.
 * The clock stands still before anything is told, so a message that comes then is still there.
 */
async function triedIn(browser: Browser, state: string, baseURL = "") {
  const page = await browser.newPage({ baseURL });
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.goto("/parts/command-bar-publish/tried");
  await page.clock.pauseAt(now);
  await page.getByRole("button", { name: "Check" }).click();
  await page.clock.runFor(100);
  // The browser keeps the name of the shop once the check has read it.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("fc-store-name")))
    .not.toBeNull();
  return partsOf(page);
}

test("PBTN-0021 until the publish is known the button stands there locked and without the turning sign, and where nobody can be asked there is none", async ({
  page,
}) => {
  const { button } = await open(page, "not-told");
  await expect(button).toBeDisabled();
  await expect(button).toHaveText("Publish");
  await expect(button).toHaveAttribute("data-phase", "idle");
  await expect(button).not.toHaveAttribute("aria-busy");
  await expect(button.locator(".loading")).toHaveCount(0);

  await open(page, "nobody-to-ask");
  await expect(button).toHaveCount(0);
});

test("a press locks the button, leads it through its words and frees it, and two messages say that it began and how it ended", async ({
  browser,
  baseURL,
}) => {
  const { page, button, messages } = await triedIn(
    browser,
    "publish-never",
    baseURL,
  );
  await expect(button).toBeEnabled();
  await expect(button).toHaveAttribute("data-phase", "idle");
  await expect(messages).toHaveCount(0);

  await button.click();
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute("aria-busy", "true");
  // Each step is looked at in its middle.
  await page.clock.runFor(500);
  for (const [word, phase, told] of [
    ["Building…", "building", []],
    ["Building…", "building", ["Publishing your storefront…"]],
    ["Building…", "building", ["Publishing your storefront…"]],
    ["Deploying…", "staging", ["Publishing your storefront…"]],
  ] as const) {
    await expect(button).toHaveText(word);
    await expect(button).toHaveAttribute("title", word);
    await expect(button).toHaveAttribute("data-phase", phase);
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expect(button.locator(".loading")).toHaveCount(1);
    await expect(button).toBeDisabled();
    await expect(messages).toHaveText([...told]);
    await page.clock.runFor(1_000);
  }
  await expect(button).toHaveText("Publish");
  await expect(button).toHaveAttribute("data-phase", "running");
  await expect(button).not.toHaveAttribute("aria-busy");
  await expect(button).toBeEnabled();
  await expect(messages).toHaveText([`Storefront published — ${SITE}`]);
});

test("a publish that this window did not start is shown too, and one message tells how it ended", async ({
  browser,
  baseURL,
}) => {
  const { page, button, messages } = await triedIn(
    browser,
    "publish-cut",
    baseURL,
  );
  await expect(button).toHaveText("Building…");
  await expect(button).toBeDisabled();
  await expect(messages).toHaveCount(0);
  // The connection ends after a second and is opened again a second later.
  await page.clock.runFor(2_500);
  await expect(button).toHaveText("Publish");
  await expect(button).toBeEnabled();
  await expect(messages).toHaveText([`Storefront published — ${SITE}`]);
});

test("PBTN-0024 who may look at the publish and not start one sees no button, and the way to the site is there", async ({
  browser,
  baseURL,
}) => {
  const { button, link } = await triedIn(browser, "publish-read-only", baseURL);
  await expect(link).toHaveAttribute("href", SITE);
  await expect(button).toHaveCount(0);
});

test("a press that comes to nothing says why in one message and frees the button", async ({
  browser,
  baseURL,
}) => {
  for (const [state, before, message, after] of [
    ["publish-refused", "running", "Nothing was saved yet.", "running"],
    [
      "publish-package-off",
      "running",
      "The package of this shop is off.",
      "running",
    ],
    ["publish-files", "failed", "Publish failed", "failed"],
  ]) {
    const { page, button, messages } = await triedIn(browser, state, baseURL);
    await expect(button, state).toHaveAttribute("data-phase", before);
    await expect(messages, state).toHaveCount(0);
    await button.click();
    await page.clock.runFor(1_500);
    await expect(messages, state).toHaveText([message]);
    await expect(button, state).toBeEnabled();
    await expect(button, state).toHaveText("Publish");
    await expect(button, state).toHaveAttribute("data-phase", after);
  }
});

test("PBTN-0022 on a phone the button shows its sign alone, and a screen reader still hears its word", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { button } = await open(page, "rest");
  await expect(button).toBeEnabled();
  const onPhone = await button.boundingBox();
  expect(onPhone?.width).toBeGreaterThan(0);
  expect(onPhone?.width).toBe(onPhone?.height);
  await expect(button).toHaveAccessibleName("Publish");
  await expect(button).toHaveAttribute("title", "Publish");

  await page.setViewportSize({ width: 1440, height: 900 });
  const onDesktop = await button.boundingBox();
  expect(onDesktop?.width).toBeGreaterThanOrEqual(112);
  await expect(button.locator("..")).toHaveCSS("margin-left", "12px");

  await open(page, "deploying");
  await expect(button).toHaveText("Deploying…");
});

test("PBTN-0023 the way to the site leads to the preview while nothing is live, and to the site after the first publish without loading the page again", async ({
  browser,
  baseURL,
}) => {
  const { page, button, link } = await triedIn(
    browser,
    "publish-never",
    baseURL,
  );
  await expect(link).toHaveAttribute("href", PREVIEW);
  // A page that is loaded again has no such mark.
  await page.evaluate(() => Object.assign(window, { mark: "here" }));
  await button.click();
  await page.clock.runFor(3_500);
  await expect(button).toHaveText("Deploying…");
  await expect(link).toHaveAttribute("href", PREVIEW);
  await page.clock.runFor(1_000);
  await expect(link).toHaveAttribute("href", SITE);

  await button.click();
  await page.clock.runFor(500);
  for (const word of ["Building…", "Building…", "Building…", "Deploying…"]) {
    await expect(button).toHaveText(word);
    await expect(link).toHaveAttribute("href", SITE);
    await page.clock.runFor(1_000);
  }
  await expect(button).toHaveText("Publish");
  await expect(link).toHaveAttribute("href", SITE);
  expect(await page.evaluate(() => Reflect.get(window, "mark"))).toBe("here");

  for (const [state, address] of [
    ["publish-failed", SITE],
    ["publish-failed-first", PREVIEW],
  ]) {
    const failed = await triedIn(browser, state, baseURL);
    await expect(failed.button, state).toHaveAttribute("data-phase", "failed");
    await expect(failed.link, state).toHaveAttribute("href", address);
  }
});
