import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const GENERAL = "/dashboard/settings/general";
const DOMAINS = "/dashboard/settings/domains";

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

/** The page Domains of the settings that stands last in the column. */
function domainsOf(page: Page) {
  const article = articles(page).last();
  const place = article.getByTestId("settings-page");
  return {
    article,
    menu: article.getByTestId("settings-nav-list"),
    /** What stands beside the menu. */
    place,
    rows: place.getByRole("listitem"),
    row: (name: string) => place.getByTestId(`domain-${name}`),
    box: place.getByRole("textbox", { name: "Web address" }),
    connect: place.getByRole("button", { name: "Connect", exact: true }),
  };
}

/** The made-up answers of the page opened next are those of this state. */
async function useSample(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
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
  await expect(menu.getByRole("link")).toHaveText(["General", "Domains"]);
  await expect(menu.locator("[aria-current]")).toHaveText(["General"]);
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
  await expect(menu.getByRole("link")).toHaveCount(30);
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

test("ODPG-0040 Domains stands in the menu of the settings for whoever may read the domains, and for nobody else", async ({
  page,
  baseURL,
}) => {
  await start(page, GENERAL);
  const { menu, rows } = domainsOf(page);
  const links = menu.getByRole("link");
  await expect(links).toHaveText(["General", "Domains"]);
  await menu.getByRole("link", { name: "Domains" }).click();
  await expect(page).toHaveURL(DOMAINS);
  await expect(menu.locator("[aria-current]")).toHaveText(["Domains"]);
  await expect(rows).toHaveCount(5);

  await useSample(page, "domains-not-allowed", baseURL);
  await start(page, GENERAL);
  await expect(links).toHaveText(["General"]);
});

test("ODPG-0038 a page that is scrolled more than one height of the column away asks nothing, and asks at once when it comes near", async ({
  page,
  baseURL,
}) => {
  const steps = [
    "Waiting for your entry",
    "Leads somewhere else",
    "Getting its certificate",
    "Live",
  ];
  await useSample(page, "domains-moving", baseURL);
  await page.clock.install();
  await start(page, "/dashboard/samples/long");
  await openSettings(page);
  await expect(page).toHaveURL(GENERAL);
  await atRest(page);
  const { article, menu, row } = domainsOf(page);
  await menu.getByRole("link", { name: "Domains" }).click();
  await expect(page).toHaveURL(DOMAINS);
  const badge = row("admin.example.com").locator(".badge");
  await expect(badge).toBeVisible();
  await atRest(page);

  await columnOf(page).evaluate((column) => {
    column.scrollTo({ top: 0, behavior: "instant" });
  });
  await atRest(page);
  const said = await badge.innerText();
  const next = steps[steps.indexOf(said) + 1];
  expect(steps.slice(1)).toContain(next);
  await page.clock.fastForward(30_000);
  // An answer to a question of these seconds would be drawn by then.
  await atRest(page);
  await expect(badge).toHaveText(said);

  await article.evaluate((box) => {
    box.scrollIntoView({ block: "start", behavior: "instant" });
  });
  await expect(badge).toHaveText(next);
});

test("ODPG-0056 leaving the page with a typed address asks first, and after it was connected nobody asks", async ({
  page,
}) => {
  const html = page.locator("html");
  const question = page.getByRole("alertdialog");
  const { box, connect, row } = domainsOf(page);
  await start(page, DOMAINS);
  await box.fill("new.example.com");
  await choose(page, "Classic");
  await expect(question).toHaveAccessibleName("Switch to Classic?");
  await page.getByTestId("confirm-modal-cancel").click();
  await expect(question).toHaveCount(0);
  await expect(html).toHaveAttribute("data-layout", "stream");
  await expect(box).toHaveValue("new.example.com");

  await connect.click();
  await expect(row("new.example.com")).toBeVisible();
  await expect(box).toHaveValue("");
  // A question would keep the layout as it is.
  await choose(page, "Classic");
  await expect(html).toHaveAttribute("data-layout", "classic");
  await expect(question).toHaveCount(0);
});

test("ODPG-0042 a long domain and its entry break inside their row on a phone, a tablet and a desktop", async ({
  page,
}) => {
  const long = [63, 63, 63, 46]
    .map((letters) => "a".repeat(letters))
    .concat("com")
    .join(".");
  expect(long).toHaveLength(242);
  await start(page, DOMAINS);
  const { box, connect, row } = domainsOf(page);
  await box.fill(long);
  await connect.click();
  const added = row(long);
  await expect(added.locator("code")).toHaveCount(2);

  for (const [width, height] of [
    [390, 844],
    [834, 1112],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await atRest(page);
    const card = await added.evaluate((each) => {
      const box = each.closest(".card")?.getBoundingClientRect();
      if (box === undefined) throw new Error("It stands in no card.");
      return { left: box.left, right: box.right };
    });
    const parts = {
      row: added,
      address: added.getByText(long, { exact: true }),
      "name of the entry": added.locator("code").first(),
      "value of the entry": added.locator("code").last(),
    };
    for (const [name, part] of Object.entries(parts)) {
      // The letters too, and not only the box that is drawn round them.
      const edges = await part.evaluate((element) => {
        const letters = document.createRange();
        letters.selectNodeContents(element);
        const boxes = [element, letters].map((each) =>
          each.getBoundingClientRect(),
        );
        return {
          left: Math.min(...boxes.map(({ left }) => left)),
          right: Math.max(...boxes.map(({ right }) => right)),
        };
      });
      const where = `${name} at ${width} px`;
      expect(edges.left, where).toBeGreaterThanOrEqual(card.left);
      expect(edges.right, where).toBeLessThanOrEqual(card.right);
    }
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(wide, `html at ${width} px`).toBeLessThanOrEqual(width);
  }
});

test("SETT-0041 another page of the settings changes what stands beside the menu and nothing around it", async ({
  page,
}) => {
  await start(page, GENERAL);
  const nav = page.getByTestId("settings-nav");
  await nav.evaluate((element) => element.setAttribute("data-mark", "here"));
  const { menu, place } = domainsOf(page);
  const heading = place.getByRole("heading", { level: 2 });
  await menu.getByRole("link", { name: "Domains" }).click();
  await expect(page).toHaveURL(DOMAINS);
  await expect(heading).toHaveText(["Domains"]);
  await expect(nav).toHaveAttribute("data-mark", "here");
  await expect(articles(page)).toHaveCount(1);
  await atRest(page);

  await page.goBack();
  await expect(page).toHaveURL(GENERAL);
  await expect(heading).toHaveText(["General"]);
});
