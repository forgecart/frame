import type { Locator, Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

test.use({ viewport: { width: 1280, height: 720 } });

/** The opened pages and the lines of the conversation, from the top to the foot. */
const articles = (page: Page) => page.getByRole("article");

const linesOf = (page: Page) => page.getByTestId("stream-bubble");

const columnOf = (page: Page) => page.locator("#layout-content");

const newReply = (page: Page) =>
  page.getByRole("button", { name: "New reply", exact: true });

/** The thin lines above and below the pages. */
const separators = (page: Page) =>
  page.getByRole("feed").getByRole("separator");

/** Opens the page that talks, once the browser has taken it over and the column stands still. */
async function start(page: Page) {
  await page.goto("/dashboard/samples/talk");
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await atRest(page);
}

/** Presses buttons of the page one after the other, without the scrolling that a pointer needs. */
async function press(page: Page, ...names: readonly string[]) {
  for (const name of names) {
    await articles(page)
      .first()
      .getByRole("button", { name, exact: true })
      .evaluate((button: HTMLElement) => button.click());
    await atRest(page);
  }
}

const scrollTop = (page: Page) =>
  columnOf(page).evaluate((column) => column.scrollTop);

const scrollHeight = (page: Page) =>
  columnOf(page).evaluate((column) => column.scrollHeight);

async function scrollTo(page: Page, place: "top" | "end") {
  await columnOf(page).evaluate((column, to) => {
    const top = to === "top" ? 0 : column.scrollHeight;
    column.scrollTo({ top, behavior: "instant" });
  }, place);
  await atRest(page);
}

async function isAtEnd(page: Page, moment: string) {
  const left = await columnOf(page).evaluate(
    (column) => column.scrollHeight - column.clientHeight - column.scrollTop,
  );
  expect(Math.abs(left), moment).toBeLessThanOrEqual(2);
}

/** Chooses a layout in the person's menu. */
async function choose(page: Page, layout: "Classic" | "Stream") {
  await page.getByTestId("sidebar").getByTestId("profile-menu-trigger").click();
  await page
    .getByTestId("profile-menu")
    .getByRole("menuitemradio", { name: layout })
    .click();
}

const edgesOf = (element: Locator) =>
  element.evaluate((box) => {
    const { left, right } = box.getBoundingClientRect();
    return { left, right };
  });

test("SIDE-0040 a question and its answer stand behind the page on which they were asked, and a page that is opened then behind them", async ({
  page,
}) => {
  await start(page);
  await press(page, "Ask", "Write", "Whole", "Over");
  const names = ["Talk", "You said", "The assistant answered"];
  await expect(articles(page)).toHaveCount(names.length);
  for (const [at, name] of names.entries()) {
    const article = articles(page).nth(at);
    await expect(article).toHaveAccessibleName(name);
    await expect(article).toHaveAttribute("aria-posinset", String(at + 1));
    await expect(article).toHaveAttribute("aria-setsize", "3");
  }
  await expect(linesOf(page).first()).toContainText(
    "How many pages do I have?",
  );
  await expect(linesOf(page).last()).toContainText("There are three pages");
  // The one below the page that asks, and none between the question and the answer.
  await expect(separators(page)).toHaveCount(1);
  await expect(articles(page).first().getByRole("separator")).toHaveCount(1);

  await articles(page)
    .first()
    .getByRole("link", { name: "Second page", exact: true })
    .click();
  await expect(articles(page)).toHaveCount(4);
  await atRest(page);
  const second = articles(page).nth(3);
  await expect(second).toHaveAccessibleName("Second page");
  await expect(second).toHaveAttribute("aria-posinset", "4");
  await expect(second).toHaveAttribute("aria-setsize", "4");
  await expect(second.locator("> :first-child")).toHaveRole("separator");
  await expect(separators(page)).toHaveCount(2);
});

test("SIDE-0041 an answer does not move a person who reads further up, and New reply leads to it", async ({
  page,
}) => {
  await start(page);
  await press(page, "Ask", "Long");
  await scrollTo(page, "top");
  await press(page, "Write");
  expect(await scrollTop(page)).toBe(0);
  // That answer is open already, so its text brings nothing new.
  await expect(newReply(page)).toHaveCount(0);

  await press(page, "Whole");
  expect(await scrollTop(page)).toBe(0);
  await expect(newReply(page)).toHaveCount(1);
  await expect(newReply(page)).toBeInViewport({ ratio: 1 });
  await newReply(page).click();
  await expect(newReply(page)).toHaveCount(0);
  await atRest(page);
  await isAtEnd(page, "after New reply");

  await scrollTo(page, "top");
  await press(page, "Write", "Whole");
  expect(await scrollTop(page)).toBe(0);
  await expect(newReply(page)).toHaveCount(1);
  await scrollTo(page, "end");
  await expect(newReply(page)).toHaveCount(0);
});

test("a person at the end goes with the answer while it grows", async ({
  page,
}) => {
  await start(page);
  await press(page, "Ask", "Long");
  await scrollTo(page, "end");
  const before = await scrollHeight(page);
  for (let time = 1; time <= 8; time += 1) {
    await press(page, "Write");
    await isAtEnd(page, `after sentence ${time}`);
    await expect(newReply(page)).toHaveCount(0);
  }
  expect(await scrollHeight(page)).toBeGreaterThan(before + 48);
});

test("a message that was sent takes the column to its line", async ({
  page,
}) => {
  await start(page);
  await press(page, "Long");
  await scrollTo(page, "top");
  await press(page, "Ask");
  const question = page.getByRole("article", { name: "You said" });
  await expect(question).toHaveCount(1);
  await expect(question).toBeInViewport({ ratio: 1 });
});

test("SIDE-0044 a line is as wide as the box in the bar and stands over it, and on a telephone as wide as the column", async ({
  page,
}) => {
  const cell = page.getByTestId("command-bar").locator("> .grid");
  const feed = page.getByRole("feed");
  await start(page);
  await press(page, "Ask", "Write", "Whole");
  await expect(linesOf(page)).toHaveCount(2);
  // Once as the page is opened in the first window, and then after each change of it.
  for (const width of [1280, 1440, 1000, 700, 390, 1440]) {
    await page.setViewportSize({ width, height: 720 });
    await atRest(page);
    const box = await edgesOf(width < 640 ? feed : cell);
    for (const line of await linesOf(page).all()) {
      const { left, right } = await edgesOf(line);
      const moment = `in a window of ${width} px`;
      expect(Math.abs(left - box.left), moment).toBeLessThanOrEqual(1);
      expect(Math.abs(right - box.right), moment).toBeLessThanOrEqual(1);
    }
  }
});

test("SIDE-0045 in Classic the page stands alone, and the lines are there again in Stream", async ({
  page,
}) => {
  await start(page);
  await press(page, "Ask", "Write", "Whole", "Over");
  await expect(linesOf(page)).toHaveCount(2);

  await choose(page, "Classic");
  await expect(page.getByRole("feed")).toHaveCount(0);
  await expect(articles(page)).toHaveCount(1);
  await expect(articles(page)).toHaveAccessibleName("Talk");
  await expect(linesOf(page)).toHaveCount(0);

  await choose(page, "Stream");
  await expect(articles(page)).toHaveCount(3);
  await expect(linesOf(page).first()).toContainText(
    "How many pages do I have?",
  );
  await expect(linesOf(page).last()).toContainText("There are three pages");
});
