import type { Locator, Page } from "@playwright/test";

import { expect, readyForDashboard, test } from "./dashboard-test.ts";

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 834, height: 1112 };

const FIRST = "/dashboard/samples/first";
const SECOND = "/dashboard/samples/second/cups";

test.use({ viewport: PHONE });

/** The bar, the menu over it, and what stands in the menu. */
function partsOf(page: Page) {
  const bar = page.getByTestId("command-bar");
  const menu = page.getByTestId("phone-menu");
  /** The box that the tiles scroll in. */
  const room = menu.locator(".fc-sidebar-entries");
  const tiles = room.locator(".menu-tile");
  return {
    bar,
    menu,
    room,
    tiles,
    opener: page.getByRole("button", { name: "Navigation" }),
    veil: page.getByTestId("phone-menu-veil"),
    logo: menu.getByRole("link", { name: "ForgeCart" }),
    shop: menu.getByTestId("store-switcher"),
    website: menu.getByRole("link", { name: "See your website" }),
    person: menu.getByTestId("profile-menu-trigger"),
    personMenu: page.getByTestId("profile-menu"),
    tile: (name: string) => tiles.filter({ hasText: new RegExp(`^${name}$`) }),
    /** The rows below the tile of a group, open or closed. */
    rows: (group: string) => room.locator(`[data-group="${group}"]`),
    heading: page.getByRole("heading"),
    /** The dark ground lies over this button while the menu is open. */
    addRow: () =>
      page
        .getByRole("button", { name: "Another row" })
        .evaluate((button: HTMLElement) => button.click()),
  };
}

/** Opens an address of the dashboard, once the browser has taken the page over. */
async function open(page: Page, address = "/dashboard") {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toBeVisible();
  return partsOf(page);
}

/** Opens the state that can be tried, once its page can be used. */
async function openTried(page: Page) {
  await page.goto("/parts/command-bar-nav/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return partsOf(page);
}

async function boxOf(part: Locator) {
  const { x, y, width, height } = await part.evaluate((element) =>
    element.getBoundingClientRect().toJSON(),
  );
  return { left: x, right: x + width, top: y, foot: y + height, height };
}

/** Waits until nothing in the part moves any more. */
async function atRest(part: Locator) {
  await part.evaluate(async (element) => {
    const moving = () =>
      element
        .getAnimations({ subtree: true })
        .filter(
          ({ timeline, playState }) =>
            timeline instanceof DocumentTimeline && playState !== "finished",
        );
    while (moving().length > 0)
      await Promise.allSettled(moving().map(({ finished }) => finished));
  });
}

/** Two drawings later: what answers a change of size has done so by then. */
function drawn(page: Page) {
  return page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
}

/** Looks at 25 drawings from the one on in which the menu is open: where the glass begins, and where the menu does. */
function watchRise(page: Page) {
  return page.evaluate(async () => {
    const nextFrame = () =>
      new Promise((next) => requestAnimationFrame(() => next(undefined)));
    while (document.querySelector("#fc-command-bar-nav[data-open]") === null)
      await nextFrame();
    const topOf = (part: string) =>
      document.querySelector(part)!.getBoundingClientRect().top;
    const frames: { glass: number; menu: number }[] = [];
    while (frames.length < 25) {
      frames.push({
        glass: topOf('[data-testid="command-bar"] > .fc-glass'),
        menu: topOf("#fc-command-bar-nav"),
      });
      await nextFrame();
    }
    return frames;
  });
}

test("DFRM-0077 the menu rises out of the bar as one piece with it, and a press beside it, on the bar or on a page, Escape and Back each take it away", async ({
  page,
}) => {
  const { bar, menu, opener, veil, tile } = await open(page, FIRST);
  await page.getByRole("link", { name: "Second page" }).click();
  await expect(page).toHaveURL(SECOND);

  const ways: [name: string, go: () => Promise<unknown>, address: string][] = [
    [
      "the dark ground",
      () => veil.click({ position: { x: 195, y: 40 } }),
      SECOND,
    ],
    ["the bar", () => bar.click({ position: { x: 200, y: 3 } }), SECOND],
    ["Escape", () => page.keyboard.press("Escape"), SECOND],
    ["Back", () => page.goBack(), FIRST],
    ["Home", () => tile("Home").click(), "/dashboard"],
  ];
  for (const [name, go, address] of ways) {
    const [frames] = await Promise.all([watchRise(page), opener.click()]);
    await expect(opener, name).toHaveAttribute("aria-expanded", "true");
    for (const { glass, menu: top } of frames)
      expect(Math.abs(glass - top), name).toBeLessThanOrEqual(1);
    // They were seen on their way, and not only at its end.
    expect(frames[0].menu - frames[24].menu, name).toBeGreaterThan(50);
    await atRest(menu);
    await expect(menu, name).toBeVisible();
    const { top, foot, height } = await boxOf(menu);
    expect(height, name).toBeGreaterThan(100);
    expect(top, name).toBeCloseTo((await boxOf(bar.locator(".fc-glass"))).top);
    expect(foot, name).toBeCloseTo((await boxOf(bar)).top);

    await go();
    await expect(opener, name).toHaveAttribute("aria-expanded", "false");
    await expect(menu, name).toBeHidden();
    await expect(page, name).toHaveURL(address);
  }
});

test("DFRM-0078 opened with a key the menu takes the focus, and leaving gives it back to the button", async ({
  page,
}) => {
  const { menu, opener, logo } = await open(page);
  await opener.press("Enter");
  await expect(logo).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  await expect(menu).toBeVisible();
  await drawn(page);
  await expect(opener).toBeFocused();
});

test("DFRM-0075 a group that was opened stays open when the rows are made anew", async ({
  page,
}) => {
  const { menu, opener, tile, rows, heading, addRow } = await openTried(page);
  await opener.click();
  await atRest(menu);
  const { height } = await boxOf(menu);
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "false");
  await expect(rows("Goods")).toHaveCSS("height", "0px");

  await tile("Goods").click();
  await expect(heading).toHaveText("/dashboard/goods");
  await expect(opener).toHaveAttribute("aria-expanded", "true");
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "true");
  await expect(rows("Goods").getByRole("link")).toHaveText(["Cups", "Bowls"]);
  await atRest(menu);
  expect((await boxOf(menu)).height).toBeGreaterThan(height + 40);

  await expect(tile("Extra")).toHaveCount(0);
  await addRow();
  await expect(tile("Extra")).toBeVisible();
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "true");
  await atRest(menu);
  expect((await boxOf(rows("Goods"))).height).toBeGreaterThan(40);

  const cups = menu.getByRole("link", { name: "Cups" });
  await cups.click();
  await expect(heading).toHaveText("/dashboard/cups");
  await expect(menu).toBeHidden();
  await opener.click();
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "true");
  await expect(menu.locator('[aria-current="page"]')).toHaveText("Cups");
  await expect(cups).toBeVisible();
  // The grey behind the rows does not come through the light: its colour lets nothing through.
  const light = await cups.evaluate((row) => {
    const { backgroundColor, content } = getComputedStyle(row, "::before");
    return { backgroundColor, content };
  });
  expect(light.content).toBe('""');
  expect(light.backgroundColor).not.toMatch(/transparent|rgba|\//);
});

test("DFRM-0076 a group that was closed stays closed when the rows are made anew", async ({
  page,
}) => {
  const { menu, opener, tile, rows, heading, addRow } = await openTried(page);
  await opener.click();
  await tile("Goods").click();
  await expect(heading).toHaveText("/dashboard/goods");
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "true");
  await expect(rows("Goods")).not.toHaveAttribute("inert");

  await tile("Goods").click();
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "false");
  await addRow();
  await expect(tile("Extra")).toBeVisible();
  await atRest(menu);
  await expect(opener).toHaveAttribute("aria-expanded", "true");
  await expect(tile("Goods")).toHaveAttribute("aria-expanded", "false");
  await expect(rows("Goods")).toHaveAttribute("inert", "");
  expect((await boxOf(rows("Goods"))).height).toBe(0);
});

test("DFRM-0079 on 390 x 500 px with a group open every row can be reached with a finger", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    hasTouch: true,
    viewport: { width: 390, height: 500 },
  });
  await readyForDashboard(context);
  const page = await context.newPage();
  const { menu, opener, room, tile, tiles, rows, heading } =
    await openTried(page);
  await opener.tap();
  await tile("Goods").tap();
  await expect(heading).toHaveText("/dashboard/goods");
  await atRest(menu);
  expect((await boxOf(menu)).top).toBeCloseTo(12);
  expect(
    await room.evaluate((box) => box.scrollHeight - box.clientHeight),
  ).toBeGreaterThan(0);

  const all = [
    ...(await tiles.all()),
    ...(await rows("Goods").getByRole("link").all()),
  ];
  // Ten tiles of the pages, the person's own, and the two rows of the group.
  expect(all).toHaveLength(13);
  for (const part of all) {
    const name = await part.innerText();
    const { top, foot, height, isOnTop } = await part.evaluate((element) => {
      const box = element.closest(".fc-sidebar-entries")!;
      const middleOf = (one: Element) => {
        const { top: begin, height: length } = one.getBoundingClientRect();
        return begin + length / 2;
      };
      box.scrollTop += middleOf(element) - middleOf(box);
      const place = element.getBoundingClientRect();
      const under = document.elementFromPoint(
        place.left + place.width / 2,
        middleOf(element),
      );
      return {
        top: place.top,
        foot: place.bottom,
        height: place.height,
        isOnTop: element.contains(under),
      };
    });
    const around = await boxOf(room);
    expect(top, name).toBeGreaterThanOrEqual(around.top);
    expect(foot, name).toBeLessThanOrEqual(around.foot);
    expect(height, name).toBeGreaterThanOrEqual(44);
    expect(isOnTop, name).toBe(true);
  }
  await context.close();
});

test("Escape closes the person's menu first, and from the themes the keyboard comes back to the button in the bar", async ({
  page,
}) => {
  const { menu, opener, person, personMenu } = await open(page);
  await opener.click();
  await person.click();
  await expect(personMenu).toBeVisible();
  await atRest(menu);
  expect((await boxOf(personMenu)).foot).toBeLessThanOrEqual(
    (await boxOf(person)).top,
  );

  await page.keyboard.press("Escape");
  await expect(personMenu).toHaveCount(0);
  await expect(opener).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeHidden();

  const cross = page.getByTestId("rightbar-close");
  await opener.click();
  await person.click();
  await personMenu.getByRole("menuitem", { name: "Theme" }).click();
  await expect(personMenu).toHaveCount(0);
  await expect(menu).toBeHidden();
  await expect(cross).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(cross).toBeHidden();
  await expect(opener).toBeFocused();
});

test("on a phone the way to the site stands beside the name of the shop", async ({
  page,
}) => {
  const { bar, menu, opener, logo, shop, website, tile } = await open(page);
  const inCells = bar
    .locator("> :not([aria-hidden], #fc-command-bar-nav)")
    .getByRole("link", { name: "See your website" });
  await opener.press("Enter");
  await atRest(menu);
  await expect(shop).toHaveText("Blue Cups");
  await expect(inCells).toHaveCount(0);
  await expect(website).toBeVisible();
  await expect(website).toHaveAttribute(
    "href",
    "https://blue-cups.shop.example",
  );
  await expect(website).toHaveAttribute("target", "_blank");
  const name = await boxOf(shop);
  const way = await boxOf(website);
  expect(way.left).toBeGreaterThanOrEqual(name.right);
  expect(way.top).toBe(name.top);
  await expect(logo).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(website).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await page.setViewportSize(TABLET);
  await opener.press("Enter");
  await expect(menu).toBeVisible();
  await expect(inCells).toBeVisible();
  await expect(website).toHaveCount(0);
  await expect(shop).toHaveText("Blue Cups");
  await expect(logo).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(tile("Home")).toBeFocused();
});

test("a page that is hidden for a moment does not make the open menu measure itself anew", async ({
  page,
}) => {
  const { bar, menu, opener } = await open(page);
  const risenBy = () =>
    bar.evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--fc-command-bar-risen-by"),
    );
  await opener.click();
  await atRest(menu);
  const before = await risenBy();
  expect(before).toMatch(/^\d+px$/);
  expect(before).not.toBe("0px");

  await page.evaluate(() => {
    document.documentElement.style.display = "none";
  });
  await drawn(page);
  expect(await risenBy()).toBe(before);
});
