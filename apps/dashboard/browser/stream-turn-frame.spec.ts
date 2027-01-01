import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const FIRST = "/dashboard/samples/first";
const LONG = "/dashboard/samples/long";
const CODE = "**/_next/static/chunks/*.js";

/** The opened pages, from the top to the foot. */
const articles = (page: Page) => page.getByRole("article");

/** Opens an address, once the browser has taken the page over. */
async function start(page: Page, address: string) {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
}

/** Presses a link in the page that was opened last, and waits for the page it opens. */
async function open(page: Page, link: string) {
  const before = await articles(page).count();
  await articles(page)
    .last()
    .getByRole("link", { name: link, exact: true })
    .click();
  await expect(articles(page)).toHaveCount(before + 1);
  await expect(articles(page).last().getByLabel("Notes")).toBeVisible();
  await atRest(page);
}

/** Opens so many pages below the first one: the second page and the first one by turns. */
async function openByTurns(page: Page, count: number) {
  for (let opened = 0; opened < count; opened += 1) {
    const isOdd = (await articles(page).count()) % 2 === 1;
    await open(page, isOdd ? "Second page" : "First page");
  }
}

/** Goes back or forward to the page that stands at place `at` in the column. */
async function walk(page: Page, way: "goBack" | "goForward", at: number) {
  await page[way]();
  await expect(articles(page).nth(at)).toHaveAttribute(
    "data-stream-turn-address",
  );
  await atRest(page);
}

/** Where a page stands in the column, whatever of it is in sight, and how high it is. */
function placeOf(page: Page, at: number) {
  return articles(page)
    .nth(at)
    .evaluate((article) => {
      const column = article.closest("#layout-content");
      if (column === null) throw new Error("It stands in no column.");
      const { top, height } = article.getBoundingClientRect();
      const edge = column.getBoundingClientRect().top;
      return { top: top - edge + column.scrollTop, height };
    });
}

/** Everything the page complains of from now on. */
function faultsOf(page: Page): string[] {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (said) => {
    if (said.type() === "error") faults.push(said.text());
  });
  return faults;
}

const STATE = "data-stream-turn-state";

test("DFRM-0045 a page that is far away stands as an outline of its last height with its title and path, and coming back it is drawn without a jump of the column", async ({
  page,
}) => {
  await start(page, FIRST);
  const first = articles(page).first();
  await openByTurns(page, 1);
  const high = await placeOf(page, 0);
  const second = await placeOf(page, 1);
  await openByTurns(page, 5);

  await expect(articles(page)).toHaveCount(7);
  await expect(first).toHaveAttribute(STATE, "unmounted");
  await expect(first).toHaveAccessibleName("First page");
  await expect(first.getByTestId("stream-turn-shimmer-trail")).toHaveText(
    "Samples",
  );
  await expect(first.getByLabel("Notes")).toHaveCount(0);
  const far = await placeOf(page, 0);
  expect(Math.abs(far.height - high.height)).toBeLessThanOrEqual(1);

  for (let at = 5; at >= 0; at -= 1) await walk(page, "goBack", at);
  await expect(first).toHaveAttribute(STATE, "live");
  await expect(first.getByLabel("Notes")).toBeVisible();
  await atRest(page);
  const back = await placeOf(page, 1);
  expect(Math.abs(back.top - second.top)).toBeLessThanOrEqual(1);
});

test("DFRM-0046 a page somebody typed into stays drawn wherever the column goes, and the words are there when the person is back", async ({
  page,
}) => {
  await start(page, FIRST);
  const first = articles(page).first();
  const notes = first.getByLabel("Notes");
  await notes.fill("12 blue cups");
  await openByTurns(page, 7);

  await expect(articles(page)).toHaveCount(8);
  await expect(articles(page).nth(1)).toHaveAttribute(STATE, "unmounted");
  await expect(first).toHaveAttribute(STATE, "live");
  await expect(notes).toHaveValue("12 blue cups");
});

test("words typed before the code of the page has come keep it drawn too", async ({
  page,
}) => {
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route(CODE, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(FIRST, { waitUntil: "commit" });
  const first = articles(page).first();
  const notes = first.getByLabel("Notes");
  await notes.fill("12 blue cups");
  await expect(first).toHaveAttribute("data-stream-turn", "");

  letGo();
  await expect(first).toHaveAttribute("data-stream-turn-address");
  await openByTurns(page, 7);
  await expect(articles(page).nth(1)).toHaveAttribute(STATE, "unmounted");
  await expect(first).toHaveAttribute(STATE, "live");
  await expect(notes).toHaveValue("12 blue cups");
});

test("DFRM-0047 two pages of one family: the second says which page holds what was typed, one button goes there, the other opens it and drops the words", async ({
  page,
}) => {
  await start(page, "/dashboard/samples/goods/cup");
  const cup = articles(page).first();
  const plate = articles(page).nth(1);
  await open(page, "Plate");
  await expect(plate).toHaveAccessibleName("Goods: plate");
  await expect(plate).toHaveAttribute(STATE, "live");
  await expect(cup).toHaveAttribute(STATE, "unmounted");
  // Nothing was typed yet, so nothing waits.
  await expect(page.getByRole("note")).toHaveCount(0);

  await walk(page, "goBack", 0);
  await cup.getByLabel("Notes").fill("blue");
  await expect(plate).toHaveAttribute(STATE, "unmounted");
  await expect(plate.getByRole("note").getByRole("paragraph")).toHaveText(
    "This page is not drawn: Goods: cup is open with what you typed into it, and the two share their data.",
  );
  await expect(
    plate.getByRole("button", { name: "Go to Goods: cup" }),
  ).toBeVisible();
  await plate
    .getByRole("button", {
      name: "Open this page and drop what I typed there",
    })
    .click();
  await expect(plate).toHaveAttribute(STATE, "live");
  await expect(plate.getByLabel("Notes")).toBeVisible();
  await expect(cup).toHaveAttribute(STATE, "unmounted");

  await walk(page, "goForward", 1);
  await walk(page, "goBack", 0);
  await expect(cup).toHaveAttribute(STATE, "live");
  await expect(cup.getByLabel("Notes")).toHaveValue("");
});

test("DFRM-0048 a page that cannot be drawn says so with a second try, and the pages around it stand", async ({
  page,
}) => {
  await start(page, FIRST);
  await open(page, "Second page");
  await page.waitForLoadState("networkidle");
  await page.route(CODE, (route) => route.abort());
  await articles(page).last().getByRole("link", { name: "Third page" }).click();

  const third = articles(page).nth(2);
  await expect(third).toContainText("This page couldn't be opened.");
  for (const at of [0, 1]) {
    const notes = articles(page).nth(at).getByLabel("Notes");
    await notes.fill(`words of ${at}`);
    await expect(notes).toHaveValue(`words of ${at}`);
  }

  await page.unroute(CODE);
  await third.getByRole("button", { name: "Try again" }).click();
  await expect(third.getByLabel("Notes")).toBeVisible();
  await expect(third).not.toContainText("This page couldn't be opened.");
  for (const at of [0, 1])
    await expect(articles(page).nth(at).getByLabel("Notes")).toHaveValue(
      `words of ${at}`,
    );
});

test("DFRM-0049 a question left open in one page is out of sight on another page, does not hear Escape there, and stands again when the person is back", async ({
  page,
}) => {
  await start(page, FIRST);
  await open(page, "Long page");
  await articles(page).last().getByRole("button", { name: "Delete" }).click();
  const question = page.getByTestId("confirm-modal");
  await expect(question).toBeVisible();
  await expect(question).toContainText("Delete this page?");

  await walk(page, "goBack", 0);
  await expect(question).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(1);

  await walk(page, "goForward", 1);
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
});

test("DFRM-0050 a screen reader hears the name of each page, its number and how many there are, and that one is still loading", async ({
  page,
}) => {
  await start(page, FIRST);
  await articles(page).last().getByRole("link", { name: "Third page" }).click();
  const third = page.getByRole("article", { name: "Third page" });
  // All of it at one moment: the page is there a little later.
  await expect(
    third.and(
      page.locator('[aria-busy="true"][aria-posinset="2"][aria-setsize="2"]'),
    ),
  ).toBeVisible();
  await expect(third.getByLabel("Notes")).toBeVisible();
  await expect(third).not.toHaveAttribute("aria-busy");
  const first = page.getByRole("article", { name: "First page" });
  await expect(first).toHaveAttribute("aria-posinset", "1");
  await expect(first).toHaveAttribute("aria-setsize", "2");
});

test("when the small bar goes and its page stays, the buttons are back in the head of the page", async ({
  page,
}) => {
  const faults = faultsOf(page);
  await start(page, LONG);
  await atRest(page);
  const long = articles(page).first();
  await page.locator("#layout-content").evaluate((column) => {
    column.scrollTo({ top: 600, behavior: "instant" });
  });
  await expect(long).toHaveAttribute("data-stream-turn-pill");
  const inBar = long
    .getByTestId("stream-turn-seat")
    .getByRole("button", { name: "Save" });
  // The browser of the test would scroll to a button before it presses it, and the bar would go.
  await inBar.evaluate((button: HTMLElement) => button.click());
  await expect(inBar).toHaveText("Save 1");

  await long
    .getByRole("button", { name: "Without a title" })
    .evaluate((button: HTMLElement) => button.click());
  await expect(long).not.toHaveAttribute("data-stream-turn-pill");
  await expect(long.getByTestId("stream-turn-seat")).toHaveCount(0);
  await expect(long.getByLabel("Notes")).toBeVisible();
  const save = page.getByRole("button", { name: /^Save/ });
  await expect(save).toHaveCount(1);
  await save.click();
  await expect(save).toHaveText("Save 2");
  await expect(page.locator("[data-stream-bar-actions-rest]")).toHaveCount(0);
  expect(faults).toEqual([]);
});
