import type { Locator, Page } from "@playwright/test";

import { expect, readyForDashboard, test } from "./dashboard-test.ts";

const FIRST = "/dashboard/samples/first";

/** The parts of the frame on this page. */
function frameOf(page: Page) {
  const notice = page.getByTestId("shell-offline");
  return {
    bar: page.getByTestId("command-bar"),
    column: page.locator("#layout-content"),
    notice,
    retry: notice.getByRole("button"),
  };
}

/** Opens an address of the dashboard, once the browser has taken the page over. */
async function open(page: Page, address: string) {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toBeVisible();
  return frameOf(page);
}

/** Opens a state of the sheet, once its page can be used. */
async function openState(page: Page, state: string) {
  await page.goto(`/parts/stream-shell/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return frameOf(page);
}

async function boxOf(part: Locator) {
  const { x, y, width, height } = await part.evaluate((element) =>
    element.getBoundingClientRect().toJSON(),
  );
  return { left: x, right: x + width, top: y, foot: y + height };
}

test("the page alone scrolls, and its end comes to rest above the bar", async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 500 });
    const { bar, column } = await open(page, FIRST);
    const last = page.getByRole("button", {
      name: "Give this place to the third page",
    });
    /** The room between the page's last button and the bar. */
    const scrolledToEnd = async () => {
      await column.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      return (await boxOf(bar)).top - (await boxOf(last)).foot;
    };
    await expect.poll(scrolledToEnd, `${width} px`).toBeGreaterThan(0);
    expect(
      await column.evaluate((element) => element.scrollTop),
      `${width} px`,
    ).toBeGreaterThan(0);
    expect((await boxOf(column)).foot, `${width} px`).toBe(500);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight),
      `${width} px`,
    ).toBe(500);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  const { bar } = await open(page, FIRST);
  expect(await boxOf(bar)).toMatchObject({ left: 130, right: 1416, foot: 884 });
});

test("the frame stays as it is while pages are opened and left", async ({
  page,
}) => {
  const { bar, column } = await open(page, FIRST);
  await bar.evaluate((element) => element.setAttribute("data-mark", "mine"));
  const opened = column.getByRole("article");

  await opened.getByRole("link", { name: "Second page" }).click();
  await expect(opened).toHaveCount(2);
  await expect(opened.last().getByRole("listitem")).not.toHaveCount(0);
  await expect(page).toHaveURL("/dashboard/samples/second/cups");
  await expect(bar).toHaveAttribute("data-mark", "mine");

  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(opened.first()).toHaveAttribute("data-stream-turn-address");
  await expect(opened).toHaveCount(2);
  await expect(bar).toHaveAttribute("data-mark", "mine");
});

test("DFRM-0082 an engine that is silent leaves the page open and says so; an answer takes the notice away, and a refusal leads to sign in", async ({
  page,
  baseURL,
}) => {
  await page
    .context()
    .addCookies([
      { name: "frame-sample", value: "no-answer", url: baseURL ?? "" },
    ]);
  await page.clock.install();
  const silent = await open(page, "/dashboard");
  const home = page.getByRole("heading", { name: "Home" });
  await expect(silent.notice).toContainText("Couldn't confirm your session.");
  await expect(silent.notice).toContainText(
    "You're still signed in, but ForgeCart didn't answer. Check your connection, then try again.",
  );
  await expect(home).toBeVisible();
  expect((await boxOf(silent.notice)).foot).toBeLessThanOrEqual(
    (await boxOf(home)).top,
  );

  // The made-up engine takes a moment, and while the clock stands still that moment does not end.
  await page.clock.pauseAt(Date.now() + 60_000);
  await silent.retry.click();
  await expect(silent.retry).toHaveAttribute("aria-busy", "true");
  await page.clock.resume();
  await expect(silent.retry).toHaveText("Try again");
  await expect(silent.notice).toBeVisible();
  await expect(home).toBeVisible();
  await expect(page).toHaveURL("/dashboard");

  const openPage = page.getByRole("heading", { name: "Open page" });
  const answers = await openState(page, "answers-again");
  await expect(answers.notice).toBeVisible();
  await answers.retry.click();
  await expect(answers.notice).toHaveCount(0);
  await expect(openPage).toBeVisible();

  const refused = await openState(page, "refused");
  await expect(openPage).toBeVisible();
  await refused.retry.click();
  await expect(page).toHaveURL("/_forgecart/sign-in");
});

test("the server sends the frame together with the page", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await readyForDashboard(page.context());
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  await expect(frameOf(page).bar).toBeVisible();
  const cross = page.getByTestId("rightbar-close");
  await expect(cross).toBeAttached();
  await expect(cross).toBeHidden();
  await page.close();
});
