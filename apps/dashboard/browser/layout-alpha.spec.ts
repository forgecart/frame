import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const FIRST = "/dashboard/samples/first";
const LONG = "/dashboard/samples/long";

test.use({ viewport: { width: 1280, height: 720 } });

/** The opened pages, from the top to the foot. */
const articles = (page: Page) => page.getByRole("article");

const columnOf = (page: Page) => page.locator("#layout-content");

const scrollTop = (page: Page) =>
  columnOf(page).evaluate((column) => column.scrollTop);

const notesOf = (page: Page, title: string) =>
  page.getByRole("article", { name: title }).getByLabel("Notes");

/** The question over the whole frame. Its ground is called `Cancel` as well. */
function questionOf(page: Page) {
  const box = page.getByRole("alertdialog");
  return {
    box,
    cancel: page.getByTestId("confirm-modal-cancel"),
    yes: (name: string) => box.getByRole("button", { name, exact: true }),
  };
}

/** The browser has taken the page over. */
async function isTakenOver(page: Page) {
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
}

/** Opens an address in Stream, and waits until the column stands still. */
async function start(page: Page, address: string) {
  await page.goto(address);
  await isTakenOver(page);
  await atRest(page);
}

/** Presses a link in the page that was opened last, and waits in Stream for the page it opens. */
async function open(page: Page, link: string) {
  const before = await articles(page).count();
  await articles(page)
    .last()
    .getByRole("link", { name: link, exact: true })
    .click();
  await expect(articles(page)).toHaveCount(before + 1);
  await atRest(page);
}

/** The person's menu, opened at the foot of the menu beside the pages. */
async function personMenu(page: Page) {
  await page.getByTestId("sidebar").getByTestId("profile-menu-trigger").click();
  return page.getByTestId("profile-menu");
}

/** Presses a layout in the person's menu. */
async function choose(page: Page, layout: "Classic" | "Stream") {
  const menu = await personMenu(page);
  await menu.getByRole("menuitemradio", { name: layout }).click();
}

async function signOut(page: Page) {
  const menu = await personMenu(page);
  await menu.getByRole("menuitem", { name: "Sign out" }).click();
}

/** One page stands in the column, and no list of them. */
async function standsAlone(page: Page, title: string) {
  await expect(page.getByRole("feed")).toHaveCount(0);
  await expect(articles(page)).toHaveCount(1);
  await expect(articles(page)).toHaveAccessibleName(title);
  await expect(articles(page)).toHaveAttribute("aria-setsize", "1");
  await expect(articles(page)).toHaveAttribute("data-stream-turn-address");
}

/** From the first page the long one and then the second are opened, and the long one is scrolled back into view. */
async function lookAtTheLongOfThree(page: Page) {
  await start(page, FIRST);
  await open(page, "Long page");
  await open(page, "Second page");
  await columnOf(page).evaluate((column) => {
    column.scrollTo({ top: column.scrollTop - 800, behavior: "instant" });
  });
  await atRest(page);
  await expect(page.locator("[data-stream-turn-view]")).toHaveAccessibleName(
    "Long page",
  );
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

test("DFRM-0055 in Classic one page stands alone and the next takes its place; after the switch to Stream the same page is there", async ({
  page,
}) => {
  await lookAtTheLongOfThree(page);
  await choose(page, "Classic");
  await standsAlone(page, "Long page");
  expect(await scrollTop(page)).toBe(0);
  await expect(page).toHaveURL(LONG);

  await articles(page).getByRole("link", { name: "Third page" }).click();
  await standsAlone(page, "Third page");
  await expect(page).toHaveURL("/dashboard/samples/third");
  await page.goBack();
  await standsAlone(page, "Long page");
  await expect(page).toHaveURL(LONG);

  await choose(page, "Stream");
  await expect(articles(page)).toHaveCount(4);
  await atRest(page);
  await expect(articles(page).nth(1)).toHaveAccessibleName("Long page");
  await expect(articles(page).nth(1)).toHaveAttribute(
    "data-stream-turn-address",
  );
  expect(await lineOffTop(page, 1)).toBeLessThanOrEqual(1);
});

test("a switch of the layout leads to the top of the page that stands alone, there and back", async ({
  page,
}) => {
  await start(page, LONG);
  for (const layout of ["Classic", "Stream", "Classic"] as const) {
    await columnOf(page).evaluate((column) => {
      column.scrollTo({ top: 400, behavior: "instant" });
    });
    await atRest(page);
    expect(await scrollTop(page), layout).toBe(400);
    await choose(page, layout);
    await expect(page.getByRole("feed")).toHaveCount(
      layout === "Stream" ? 1 : 0,
    );
    await atRest(page);
    expect(await scrollTop(page), layout).toBe(0);
  }
});

test("a switch of the layout asks before typed words are lost, and a no changes nothing", async ({
  page,
}) => {
  await lookAtTheLongOfThree(page);
  await choose(page, "Classic");
  await standsAlone(page, "Long page");
  const notes = notesOf(page, "Long page");
  await notes.fill("blue");

  await choose(page, "Stream");
  const { box, cancel, yes } = questionOf(page);
  await expect(box).toHaveAccessibleName("Switch to Stream?");
  await expect(box).toContainText(
    "The open page loads again. What you typed into it and did not save is lost.",
  );
  await expect(page.locator("[inert] .fc-app-surface")).toHaveCount(1);
  await cancel.click();
  await expect(box).toHaveCount(0);
  await expect(page.locator("[inert] .fc-app-surface")).toHaveCount(0);
  // The menu was closed for the question, and its button has the keyboard again.
  await expect(
    page.getByTestId("sidebar").getByTestId("profile-menu-trigger"),
  ).toBeFocused();
  await standsAlone(page, "Long page");
  await expect(notes).toHaveValue("blue");

  await choose(page, "Stream");
  await yes("Switch").click();
  await expect(articles(page)).toHaveCount(3);
  await atRest(page);
  await expect(articles(page).nth(1)).toHaveAccessibleName("Long page");
  await expect(articles(page).nth(1)).toHaveAttribute(
    "data-stream-turn-address",
  );
  expect(await lineOffTop(page, 1)).toBeLessThanOrEqual(1);
});

test("words typed before the code of the page has come are asked about too, and an empty box is not", async ({
  page,
}) => {
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(FIRST, { waitUntil: "commit" });
  const notes = notesOf(page, "First page");
  await notes.fill("blue");
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(0);
  letGo();
  await isTakenOver(page);
  await atRest(page);

  await choose(page, "Classic");
  const { box } = questionOf(page);
  await expect(box).toHaveAccessibleName("Switch to Classic?");
  await expect(box).toContainText(
    "Only the page in front stays open, and it loads again. What you typed into a page and did not save is lost.",
  );
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(page.getByRole("feed")).toHaveCount(1);
  await expect(notes).toHaveValue("blue");

  await notes.fill("");
  await choose(page, "Classic");
  await standsAlone(page, "First page");
  await expect(box).toHaveCount(0);
});

test("signing out asks before typed words are lost", async ({ page }) => {
  await start(page, FIRST);
  const notes = notesOf(page, "First page");
  await notes.fill("blue");

  await signOut(page);
  const { box, cancel, yes } = questionOf(page);
  await expect(box).toHaveAccessibleName("Sign out?");
  await expect(box).toContainText(
    "What you typed and did not save or send is lost.",
  );
  await cancel.click();
  await expect(box).toHaveCount(0);
  await expect(page).toHaveURL(FIRST);
  await expect(notes).toHaveValue("blue");

  await signOut(page);
  await yes("Sign out").click();
  await expect(page).toHaveURL("/_forgecart/sign-out");
});

test("a page that is loaded anew in Classic stands alone", async ({ page }) => {
  await start(page, FIRST);
  await choose(page, "Classic");
  await standsAlone(page, "First page");

  await page.reload();
  await standsAlone(page, "First page");
  const notes = notesOf(page, "First page");
  await notes.fill("blue");
  await expect(notes).toHaveValue("blue");
});
