import type { Locator, Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

/** What the window becomes, one after the other. */
const SIZES = [
  { width: 700, height: 720 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
  { width: 1000, height: 500 },
  { width: 1280, height: 720 },
];

/** The opened pages, from the top to the foot. */
const articles = (page: Page) => page.getByRole("article");

const columnOf = (page: Page) => page.locator("#layout-content");

/** Opens the long page, and below it the second page and the long one again. */
async function openThree(page: Page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dashboard/samples/long");
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await atRest(page);
  for (const [at, name] of ["Second page", "Long page"].entries()) {
    const link = articles(page)
      .nth(at)
      .getByRole("link", { name, exact: true });
    await link.click();
    await expect(articles(page)).toHaveCount(at + 2);
    await atRest(page);
  }
}

/** Gives the window each of the sizes, and calls `look` once the column has come to rest in it. */
async function resize(page: Page, look: (moment: string) => Promise<void>) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await atRest(page);
    await look(`${size.width} x ${size.height}`);
  }
}

/** Makes the bar so high, as it does itself when it grows. */
async function setBar(page: Page, height: string) {
  await page.locator(".fc-app-surface").evaluate((surface, reach) => {
    surface.style.setProperty("--fc-stream-bar-h", reach);
  }, height);
  await atRest(page);
}

/** How far the top of `element` is below the top of the column. */
const belowTop = (element: Locator) =>
  element.evaluate((box) => {
    const column = box.closest("#layout-content");
    if (column === null) throw new Error("It stands in no column.");
    return box.getBoundingClientRect().top - column.getBoundingClientRect().top;
  });

test("the top of the page that is open stays where it is while the window changes", async ({
  page,
}) => {
  await openThree(page);
  const third = articles(page).nth(2);
  const before = await belowTop(third);
  await resize(page, async (moment) => {
    const moved = Math.abs((await belowTop(third)) - before);
    expect(moved, moment).toBeLessThanOrEqual(2);
  });
});

test("a person at the end stays at the end while the window and the bar change", async ({
  page,
}) => {
  await openThree(page);
  const column = columnOf(page);
  await column.evaluate((box) => {
    box.scrollTo({ top: box.scrollHeight, behavior: "instant" });
  });
  await atRest(page);
  const isAtEnd = async (moment: string) => {
    const left = await column.evaluate(
      (box) => box.scrollHeight - box.clientHeight - box.scrollTop,
    );
    expect(Math.abs(left), moment).toBeLessThanOrEqual(2);
  };
  await isAtEnd("at first");
  await resize(page, isAtEnd);
  for (const height of ["300px", "120px"]) {
    await setBar(page, height);
    await isAtEnd(`a bar of ${height}`);
  }
});

test("DFRM-0052 a page above grows by 1,000 px, the window gets narrow, the bar gets higher: the row the reader looks at stays within 2 px", async ({
  page,
}) => {
  await openThree(page);
  const row = articles(page).nth(2).getByText("Line 45", { exact: true });
  const off = (await belowTop(row)) - 200;
  await columnOf(page).evaluate((column, top) => {
    column.scrollBy({ top, behavior: "instant" });
  }, off);
  await atRest(page);
  await row.click();
  const before = await belowTop(row);
  expect(Math.abs(before - 200)).toBeLessThanOrEqual(2);
  const stays = async (moment: string) => {
    const moved = Math.abs((await belowTop(row)) - before);
    expect(moved, moment).toBeLessThanOrEqual(2);
  };

  const first = articles(page).first();
  const heightOfFirst = () =>
    first.evaluate((article) => article.getBoundingClientRect().height);
  const height = await heightOfFirst();
  const longer = first.getByRole("button", { name: "Longer" });
  // Without the pointer, which would make the button the reader's place.
  await longer.evaluate((button: HTMLElement) => button.click());
  await atRest(page);
  expect(await heightOfFirst()).toBeCloseTo(height + 1000, 0);
  await stays("a page above is longer");
  await resize(page, stays);
  await setBar(page, "180px");
  await stays("a bar of 180px");

  // The reader scrolls, and the page grows before anything could be told of it.
  await longer.evaluate((button: HTMLElement) => {
    button
      .closest("#layout-content")
      ?.scrollTo({ top: 0, behavior: "instant" });
    button.click();
  });
  await atRest(page);
  expect(await heightOfFirst()).toBeGreaterThan(height + 1900);
  expect(await columnOf(page).evaluate((column) => column.scrollTop)).toBe(0);
});
