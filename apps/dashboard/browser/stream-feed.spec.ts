import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const LONG = "/dashboard/samples/long";
const CODE = "**/_next/static/chunks/*.js";

/** The opened pages, from the top to the foot. */
const articles = (page: Page) => page.getByRole("article");

const columnOf = (page: Page) => page.locator("#layout-content");

const scrollTop = (page: Page) =>
  columnOf(page).evaluate((column) => column.scrollTop);

/** Opens an address, once the browser has taken the page over and the column stands still. */
async function start(page: Page, address = LONG) {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await atRest(page);
}

/** Presses a link in the page that was opened last, and waits for the page it opens. */
async function press(page: Page, link: string) {
  const before = await articles(page).count();
  await articles(page)
    .last()
    .getByRole("link", { name: link, exact: true })
    .click();
  await expect(articles(page)).toHaveCount(before + 1);
  await atRest(page);
}

/** Goes back to the page that stands at place `at` in the column. */
async function goBackTo(page: Page, at: number) {
  await page.goBack();
  await expect(articles(page).nth(at)).toHaveAttribute(
    "data-stream-turn-address",
  );
  await atRest(page);
}

async function scrollTo(page: Page, top: number) {
  await columnOf(page).evaluate((column, pixels) => {
    column.scrollTo({ top: pixels, behavior: "instant" });
  }, top);
}

/** How far the line above the page at place `at` is from the top of the column. */
function lineOffTop(page: Page, at: number) {
  return articles(page)
    .nth(at - 1)
    .locator("> [data-stream-turn-line]")
    .evaluate((line) => {
      const column = line.closest("#layout-content");
      if (column === null) throw new Error("It stands in no column.");
      const edge = column.getBoundingClientRect().top;
      return Math.abs(line.getBoundingClientRect().top - edge);
    });
}

const heightOf = (page: Page, at: number) =>
  articles(page)
    .nth(at)
    .evaluate((article) => article.getBoundingClientRect().height);

const heightOfFoot = (page: Page) =>
  page
    .getByTestId("stream-foot")
    .evaluate((foot) => foot.getBoundingClientRect().height);

/** Writes `scrollTop` down in each drawing from now on. What it gives back tells the different values. */
async function scrollTops(page: Page) {
  const tops = await columnOf(page).evaluateHandle((column) => {
    const seen = new Set<number>();
    const look = () => {
      seen.add(column.scrollTop);
      requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  return () => tops.evaluate((seen) => [...seen]);
}

/**
 * Presses `Longer` of the page at place `longer` in the first drawing in which the line
 * above the page at place `at` is at the top. That page need not be there yet. Gives the
 * height that the longer page had before.
 */
function lengthenOnArrival(page: Page, at: number, longer: number) {
  return columnOf(page).evaluate(
    async (column, places) => {
      const isThere = () => {
        const pages = column.querySelectorAll("article");
        if (pages.length <= places.at) return false;
        const line = pages[places.at - 1].querySelector(
          ":scope > [data-stream-turn-line]",
        );
        if (line === null) return false;
        const edge = column.getBoundingClientRect().top;
        return Math.abs(line.getBoundingClientRect().top - edge) <= 1;
      };
      do await new Promise((done) => requestAnimationFrame(done));
      while (!isThere());
      const article = column.querySelectorAll("article")[places.longer];
      const before = article.getBoundingClientRect().height;
      [...article.querySelectorAll("button")]
        .find((button) => button.textContent === "Longer")
        ?.click();
      return before;
    },
    { at, longer },
  );
}

/** Opens a short page below the long one and a long one below that, which gets longer as it arrives. Gives what `scrollTop` was on the way to the short one. */
async function openShortAndLong(page: Page) {
  await start(page);
  const tops = await scrollTops(page);
  await press(page, "Second page");
  expect(await lineOffTop(page, 1)).toBeLessThanOrEqual(1);
  expect(await heightOfFoot(page)).toBeGreaterThan(0);
  const seen = await tops();

  const lengthened = lengthenOnArrival(page, 2, 2);
  await press(page, "Long page");
  const before = await lengthened;
  await atRest(page);
  expect(await lineOffTop(page, 2)).toBeLessThanOrEqual(1);
  expect(await heightOf(page, 2)).toBeCloseTo(before + 1000, 0);
  return seen;
}

/** Turns the wheel over the column, and gives the place where it comes to rest. */
async function turnWheel(page: Page, by: number) {
  const turned = await columnOf(page).evaluateHandle((column) => ({
    place: new Promise<number>((told) => {
      column.addEventListener("scrollend", () => told(column.scrollTop), {
        once: true,
      });
    }),
  }));
  await columnOf(page).hover();
  await page.mouse.wheel(0, by);
  return turned.evaluate(({ place }) => place);
}

for (const [layout, other] of [
  ["stream", "classic"],
  ["classic", "stream"],
])
  test(`in the layout ${layout} a reader who scrolls before the browser has taken the page over stays where they are`, async ({
    page,
  }) => {
    await page.goto(`/dashboard?layout=${other}`);
    await expect(page.locator("html")).toHaveAttribute("data-layout", other);
    // The address names another layout than the browser keeps, and then it is the one that is kept.
    for (const address of [`${LONG}?layout=${layout}`, LONG]) {
      // The page is there as the server drew it, and its code is still on the way.
      let send = () => {};
      const sent = new Promise<void>((done) => (send = done));
      await page.route(CODE, async (route) => {
        await sent;
        await route.continue();
      });
      await page.goto(address, { waitUntil: "commit" });
      await expect(articles(page).getByLabel("Notes")).toBeVisible();
      const place = await turnWheel(page, 400);
      expect(place, address).toBeGreaterThan(300);

      send();
      await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
      await expect(page.getByRole("feed")).toHaveCount(
        layout === "stream" ? 1 : 0,
      );
      await atRest(page);
      expect(await scrollTop(page), address).toBe(place);
      await page.unroute(CODE);
    }
  });

test("DFRM-0051 a new page glides to the top of the column and is held there while it grows; also a short last one reaches the top", async ({
  page,
}) => {
  const seen = await openShortAndLong(page);
  expect(seen.length).toBeGreaterThanOrEqual(4);
});

test("a page that gets higher above the new one does not push it away while it comes to rest", async ({
  page,
}) => {
  await start(page);
  await press(page, "Second page");
  const lengthened = lengthenOnArrival(page, 2, 0);
  await press(page, "Third page");
  const before = await lengthened;
  await atRest(page);
  expect(await lineOffTop(page, 2)).toBeLessThanOrEqual(1);
  expect(await heightOf(page, 0)).toBeCloseTo(before + 1000, 0);
});

test("whoever turns the wheel while a page glides in stops the column where it is", async ({
  page,
}) => {
  await start(page);
  const stopped = columnOf(page).evaluate(async (column) => {
    do await new Promise((done) => requestAnimationFrame(done));
    while (column.scrollTop <= 100);
    const top = column.scrollTop;
    column.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    return top;
  });
  await press(page, "Second page");
  const top = await stopped;
  await atRest(page);
  expect(Math.abs((await scrollTop(page)) - top)).toBeLessThanOrEqual(1);
  expect(await lineOffTop(page, 1)).toBeGreaterThan(1);
});

test("DFRM-0053 scrolling changes neither the address nor the history; when it is quiet, the page most in sight is the centre, and those near it are drawn", async ({
  page,
}) => {
  await start(page);
  await press(page, "Second page");
  await press(page, "First page");
  const entry = () =>
    page.evaluate(() => [window.location.href, window.history.length]);
  const before = await entry();

  await scrollTo(page, 300);
  await atRest(page);
  const inView = page.locator("[data-stream-turn-view]");
  await expect(inView).toHaveAccessibleName("Long page");
  await expect(inView).toHaveCount(1);
  const offscreen = "data-stream-turn-offscreen";
  await expect(articles(page).nth(0)).not.toHaveAttribute(offscreen);
  await expect(articles(page).nth(1)).toHaveAttribute(offscreen);
  await expect(articles(page).nth(2)).toHaveAttribute(offscreen);
  expect(await entry()).toEqual(before);
});

test("DFRM-0054 Back goes to the page of that entry, with the focus on its heading", async ({
  page,
}) => {
  await start(page);
  await press(page, "Second page");
  await goBackTo(page, 0);
  await expect(
    page.getByRole("heading", { name: "Long page", exact: true }),
  ).toBeFocused();
  await expect(page.getByTestId("stream-announce")).toHaveText(
    "Long page opened",
  );
  expect(await scrollTop(page)).toBe(0);
  await expect(page).toHaveURL(LONG);
});

test("DFRM-0056 with the setting for less motion the page is there at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const seen = await openShortAndLong(page);
  expect(seen).toHaveLength(2);
  expect(seen[0]).toBe(0);
});

test("the button of a page that is not drawn leads to the page that holds the words", async ({
  page,
}) => {
  await start(page, "/dashboard/samples/goods/cup");
  await press(page, "Plate");
  await goBackTo(page, 0);
  const notes = articles(page).first().getByLabel("Notes");
  await notes.fill("blue");
  const way = page.getByRole("button", { name: "Go to Goods: cup" });
  await expect(way).toHaveCount(1);
  await columnOf(page).evaluate((column) => {
    column.scrollTo({ top: column.scrollHeight, behavior: "instant" });
  });
  await atRest(page);
  expect(await scrollTop(page)).toBeGreaterThan(0);

  await way.click();
  await expect.poll(() => scrollTop(page)).toBe(0);
  await atRest(page);
  expect(await scrollTop(page)).toBe(0);
  await expect(notes).toHaveValue("blue");
});
