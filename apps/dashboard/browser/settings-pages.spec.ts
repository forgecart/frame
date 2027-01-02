import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const GENERAL = "/dashboard/settings/general";

test.use({ viewport: { width: 1280, height: 720 } });

/** The opened pages, from the top to the foot. */
const articles = (page: Page) => page.getByRole("article");

const columnOf = (page: Page) => page.locator("#layout-content");

/** The page General of the settings that stands first in the column. */
function generalOf(page: Page) {
  const article = articles(page).first();
  return {
    article,
    /** The card with the menu of the settings, beside the page. */
    menu: article.getByTestId("settings-nav-list"),
    box: article.getByRole("textbox"),
    save: article.getByTestId("settings-general-save"),
    discard: article.getByTestId("settings-general-discard"),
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

/** The person's menu, opened at the foot of the menu beside the pages. */
async function personMenu(page: Page) {
  await page.getByTestId("sidebar").getByTestId("profile-menu-trigger").click();
  return page.getByTestId("profile-menu");
}

/** Opens the settings with the person's menu. */
async function openSettings(page: Page) {
  const menu = await personMenu(page);
  await menu.getByRole("menuitem", { name: "Settings", exact: true }).click();
}

/** Presses a layout in the person's menu. */
async function choose(page: Page, layout: "Classic" | "Stream") {
  const menu = await personMenu(page);
  await menu.getByRole("menuitemradio", { name: layout }).click();
}

/** A save has been answered, and its message stands in the corner. */
async function isSaved(page: Page) {
  const message = page.locator(".alert", {
    hasText: "Settings saved successfully",
  });
  await expect(message).toBeVisible();
}

test("SETT-0033 Settings in the menu of the person leads to General inside the settings, and the menu there has an entry for each page", async ({
  page,
}) => {
  await start(page, "/dashboard");
  const person = await personMenu(page);
  await expect(person.getByText("My profile")).toHaveCount(0);
  await person.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(GENERAL);

  const article = page.locator("[data-stream-turn-address]");
  await expect(article.getByRole("heading", { level: 1 })).toHaveText([
    "Settings",
  ]);
  await expect(
    article.getByRole("heading", { level: 2, name: "General" }),
  ).toBeVisible();
  const menu = article.getByTestId("settings-nav-list");
  await expect(menu).toBeVisible();
  await expect(menu.getByText("Store", { exact: true })).toBeVisible();
  await expect(menu.getByText("Account", { exact: true })).toHaveCount(0);
  await expect(menu.getByRole("link")).toHaveText(["General"]);
  await expect(menu.getByRole("link")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveTitle("General · Settings · ForgeCart");
});

test("SETT-0017 the address of the settings alone shows General with its own address, and Back goes to the page before", async ({
  page,
}) => {
  await start(page, "/dashboard/settings?from=mail");
  await expect(page).toHaveURL(`${GENERAL}?from=mail`);
  await expect(generalOf(page).box).toHaveValue("Blue Cups");

  await start(page, "/dashboard");
  await openSettings(page);
  await expect(page).toHaveURL(GENERAL);
  await atRest(page);
  await page.goBack();
  await expect(page).toHaveURL("/dashboard");
  await atRest(page);
  await page.goForward();
  await expect(page).toHaveURL(GENERAL);
});

test("SETT-0051 after a save the menu beside the pages has the new name without the page being loaded again", async ({
  page,
}) => {
  await start(page, GENERAL);
  const tile = page.getByTestId("sidebar").getByTestId("store-switcher");
  await expect(tile).toHaveText("Blue Cups");
  const loads: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads.push(request.url());
  });

  const { box, save } = generalOf(page);
  await box.fill("Blue Bowls");
  await save.click();
  await expect(tile).toHaveText("Blue Bowls");
  await isSaved(page);
  expect(loads).toEqual([]);
});

test("SETT-0054 with typed words the switch of the layout asks, and a no leaves them; after a save or Discard nobody asks", async ({
  page,
}) => {
  const html = page.locator("html");
  const question = page.getByRole("alertdialog");
  const { box, save, discard } = generalOf(page);
  await start(page, GENERAL);
  await box.fill("Blue Bowls");
  await choose(page, "Classic");
  await expect(question).toHaveAccessibleName("Switch to Classic?");
  await page.getByTestId("confirm-modal-cancel").click();
  await expect(question).toHaveCount(0);
  await expect(html).toHaveAttribute("data-layout", "stream");
  await expect(box).toHaveValue("Blue Bowls");

  await discard.click();
  await expect(box).toHaveValue("Blue Cups");
  // A question would keep the layout as it is.
  await choose(page, "Classic");
  await expect(html).toHaveAttribute("data-layout", "classic");
  await expect(question).toHaveCount(0);

  await expect(page.getByRole("feed")).toHaveCount(0);
  await box.fill("Red Bowls");
  await save.click();
  await isSaved(page);
  await expect(box).toHaveValue("Red Bowls");
  await choose(page, "Stream");
  await expect(html).toHaveAttribute("data-layout", "stream");
  await expect(question).toHaveCount(0);
});

test("SETT-0055 in Stream a person with a typed name opens another page and comes back, and the typed name is there", async ({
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
  const { article, box } = generalOf(page);
  await page.goto(GENERAL, { waitUntil: "commit" });
  await box.fill("Blue Bowls");
  await expect(article).toHaveAttribute("data-stream-turn", "");
  letGo();
  await isTakenOver(page);
  await atRest(page);

  const opened = async (count: number) => {
    await expect(articles(page)).toHaveCount(count);
    await atRest(page);
  };
  const tiles = page.getByTestId("sidebar").locator(".fc-sidebar-entries");
  await tiles.getByRole("link", { name: "Home" }).click();
  await opened(2);
  await page.goBack();
  await expect(page).toHaveURL(GENERAL);
  await atRest(page);
  await expect(box).toHaveValue("Blue Bowls");

  await article.getByTestId("settings-page").evaluate((place) => {
    const link = document.createElement("a");
    link.href = "/dashboard/samples/first";
    link.textContent = "To the samples";
    place.append(link);
  });
  await article.getByRole("link", { name: "To the samples" }).click();
  await opened(3);
  for (let count = 4; count <= 8; count += 1) {
    const name = count % 2 === 0 ? "Second page" : "First page";
    await articles(page)
      .last()
      .getByRole("link", { name, exact: true })
      .click();
    await opened(count);
  }

  const second = articles(page).nth(1);
  await expect(second).toHaveAccessibleName("Home");
  await expect(second).toHaveAttribute("data-stream-turn-state", "unmounted");
  await expect(article).toHaveAttribute("data-stream-turn-state", "live");
  await expect(box).toHaveValue("Blue Bowls");
});

test("SETT-0039 the card of a long menu ends 16 px above the bar at rest, on the way and pinned, and the column does not move by itself", async ({
  page,
}) => {
  await start(page, GENERAL);
  const { menu } = generalOf(page);
  const column = columnOf(page);
  await menu
    .getByRole("listitem")
    .filter({ hasText: "General" })
    .evaluate((row) => {
      for (let copies = 0; copies < 28; copies += 1)
        row.after(row.cloneNode(true));
    });
  await expect(menu.getByRole("link")).toHaveCount(29);
  await atRest(page);

  /** How far the foot of the card is above the reach of the bar. */
  const aboveBar = () =>
    menu.evaluate((card) => {
      const pages = card.closest("#layout-content");
      const surface = card.closest(".fc-app-surface");
      if (pages === null || surface === null)
        throw new Error("It stands in no column.");
      const reach = Number.parseFloat(
        getComputedStyle(surface).getPropertyValue("--fc-stream-bar-h"),
      );
      const edge = pages.getBoundingClientRect().bottom - reach;
      return edge - card.getBoundingClientRect().bottom;
    });
  const end = await column.evaluate(
    ({ scrollHeight, clientHeight }) => scrollHeight - clientHeight,
  );
  expect(end).toBeGreaterThan(10);
  for (const top of [0, end / 2, 40, end]) {
    await column.evaluate((box, place) => {
      box.scrollTo({ top: place, behavior: "instant" });
    }, top);
    await atRest(page);
    const moved = await column.evaluate((box) => box.scrollTop);
    // The page has one card, and the column may end before the 40 px.
    const stood = Math.min(top, end);
    expect(Math.abs(moved - stood), `at ${top} px`).toBeLessThanOrEqual(1);
    expect(
      Math.abs((await aboveBar()) - 16),
      `at ${top} px`,
    ).toBeLessThanOrEqual(2);
  }
});
