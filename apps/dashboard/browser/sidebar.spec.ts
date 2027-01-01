import type { Locator, Page } from "@playwright/test";

import { expect, readyForDashboard, test } from "./dashboard-test.ts";

/** The parts of the menu on this page. */
function menuOf(page: Page) {
  const plate = page.getByTestId("sidebar");
  /** The box that the tiles scroll in. */
  const room = plate.locator(".fc-sidebar-entries");
  return {
    plate,
    room,
    logo: plate.getByRole("link", { name: "ForgeCart" }),
    /** The tile with the name of the open shop. */
    shop: plate.getByTestId("store-switcher"),
    person: plate.getByTestId("profile-menu-trigger"),
    /** The tiles of the pages and groups. */
    tiles: room.locator(".menu-tile"),
    tile: (name: string) =>
      room.locator(".menu-tile").filter({ hasText: new RegExp(`^${name}$`) }),
    heading: page.getByRole("heading"),
  };
}

/** Opens `/dashboard`, once the browser has taken the page over. */
async function open(page: Page) {
  await page.goto("/dashboard");
  await expect(page.locator("[data-stream-turn-address]")).toBeVisible();
  return menuOf(page);
}

/** Opens the state that can be tried in a window too low for all tiles, once its page can be used. */
async function openTried(page: Page) {
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto("/parts/sidebar/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return menuOf(page);
}

async function boxOf(part: Locator) {
  return part.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, foot: bottom };
  });
}

/** By how many pixels a part stands out of a box, above or below it; 0 when it is whole inside. */
async function outOf(box: Locator, part: Locator) {
  const around = await boxOf(box);
  const { top, foot } = await boxOf(part);
  return Math.max(0, around.top - top, foot - around.foot);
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

/**
 * Presses a link, and gives the pixels between the first place of the light and the new tile's pill, for each
 * light that is on its way then, and how far the pill of the open page stood above the one of the new page.
 * All of it in the page: the light is there sooner than a test could look.
 */
function pressAndSeeLight(link: Locator) {
  return link.evaluate(async (pressed: HTMLElement) => {
    const topOfLit = () =>
      document
        .querySelector(".fc-sidebar-entries .active .menu-tile-icon")!
        .getBoundingClientRect().top;
    const room = document.querySelector(".fc-sidebar-entries")!;
    // How far the tiles are scrolled does not count: the new tile comes into sight meanwhile.
    const before = topOfLit() + room.scrollTop;
    pressed.click();
    await new Promise((done) => requestAnimationFrame(done));
    const moving = document.getAnimations().flatMap(({ effect, finished }) => {
      if (!(effect instanceof KeyframeEffect)) return [];
      const [first] = effect.getKeyframes();
      const top = first.top ?? first.inset;
      if (effect.pseudoElement !== "::before" || top === undefined) return [];
      const light = {
        onOpenTile: effect.target?.matches(".active .menu-tile-icon"),
        top: Number.parseFloat(String(top)),
      };
      return [{ light, finished }];
    });
    const lights = moving.map(({ light }) => light);
    const way = before - (topOfLit() + room.scrollTop);
    // Who presses next does not find this light still on its way.
    await Promise.allSettled(moving.map(({ finished }) => finished));
    return { lights, way };
  });
}

test("DFRM-0066 the tile says the name of the open shop, its code while it has none, and Store while none is known, and never the name of another shop", async ({
  page,
  baseURL,
}) => {
  const names = ["Store", "Blue Cups", "blue-cups", "Red Plates"];
  for (const [state, name] of [
    ["no-answer", "Store"],
    ["signed-in", "Blue Cups"],
    ["shop-without-name", "blue-cups"],
    ["second-person", "Red Plates"],
    // Nobody says what the shop is called: this browser kept it.
    ["no-answer", "Red Plates"],
  ]) {
    await page
      .context()
      .addCookies([{ name: "frame-sample", value: state, url: baseURL ?? "" }]);
    const { plate, shop } = await open(page);
    await expect(shop, state).toHaveText(name);
    await expect(shop, state).toHaveAttribute("title", name);
    for (const other of names.filter((one) => one !== name))
      await expect(plate, state).not.toContainText(other);
  }
});

test("DFRM-0067 the tile of the open page is marked and comes into sight, and the light goes over to it from the tile before", async ({
  page,
}) => {
  const { room, plate, tile, heading } = await openTried(page);
  const marked = plate.locator("[aria-current], .active");
  await expect(marked).toHaveText("Home");
  expect(await outOf(room, tile("Parts"))).toBeGreaterThan(0);

  const { lights, way } = await pressAndSeeLight(
    page.getByRole("link", { name: "Open Parts" }),
  );
  await expect(heading).toHaveText("/dashboard/parts");
  await expect(marked).toHaveText("Parts");
  await expect(tile("Parts")).toHaveAttribute("aria-current", "page");
  await expect(tile("Parts")).toContainClass("active");
  await expect.poll(() => outOf(room, tile("Parts"))).toBe(0);
  expect(way).toBeLessThan(-100);
  expect(lights).toEqual([{ onOpenTile: true, top: expect.any(Number) }]);
  expect(Math.abs(lights[0].top - way)).toBeLessThanOrEqual(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const still = await pressAndSeeLight(tile("Lists"));
  await expect(marked).toHaveText("Lists");
  expect(still.lights).toEqual([]);
});

test("DFRM-0068 from 1025 px on the menu stands beside the pages, below that there is none", async ({
  page,
  browser,
  baseURL,
}) => {
  for (const [width, count] of [
    [1025, 1],
    [1024, 0],
    [390, 0],
  ]) {
    await page.setViewportSize({ width, height: 800 });
    const { plate } = await open(page);
    await expect(plate, `${width} px`).toHaveCount(count);
    if (count === 1) await expect(plate).toBeVisible();
  }

  // The server knows no width and sends the menu to everybody.
  const sent = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await readyForDashboard(sent.context());
  for (const width of [1024, 390]) {
    await sent.setViewportSize({ width, height: 800 });
    await sent.goto("/dashboard");
    const { plate } = menuOf(sent);
    await expect(plate, `${width} px`).toBeAttached();
    await expect(plate, `${width} px`).toBeHidden();
    const { left } = await boxOf(sent.locator("#layout-content"));
    expect(left, `${width} px`).toBe(0);
  }
  await sent.close();
});

test("the foot of the menu stands on one line with the foot of the bar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { plate } = await open(page);
  expect(await boxOf(plate)).toEqual({
    left: 16,
    right: 106,
    top: 16,
    foot: 884,
  });
  expect((await boxOf(page.getByTestId("command-bar"))).foot).toBe(884);
});

test("DFRM-0069 the tile of the shop can be neither pressed nor reached with the keyboard", async ({
  page,
}) => {
  const { logo, tile, shop } = await open(page);
  await logo.focus();
  await page.keyboard.press("Tab");
  await expect(tile("Home")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(logo).toBeFocused();

  const pages = page.getByRole("article");
  const before = await page.locator("body").innerText();
  await shop.click();
  await drawn(page);
  await expect(page).toHaveURL("/dashboard");
  await expect(pages).toHaveCount(1);
  await expect(page.locator("[popover], dialog[open]")).toHaveCount(0);
  expect(await page.locator("body").innerText()).toBe(before);
});

test("DFRM-0070 in a window 500 px high every tile can be reached", async ({
  page,
}) => {
  const { room, logo, shop, person, tiles } = await openTried(page);
  expect(
    await room.evaluate((box) => box.scrollHeight - box.clientHeight),
  ).toBeGreaterThan(0);
  const names = await tiles.allInnerTexts();
  expect(names).toEqual([
    "Home",
    "Goods",
    "Visits",
    "Letters",
    "Pictures",
    "Colours",
    "Words",
    "Lists",
    "Notes",
    "Parts",
  ]);

  await logo.focus();
  for (const [index, name] of names.entries()) {
    await page.keyboard.press("Tab");
    const reached = tiles.nth(index);
    await expect(reached, name).toBeFocused();
    await expect.poll(() => outOf(room, reached), name).toBe(0);
    for (const part of [shop, person])
      await expect(part, name).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press("Tab");
  await expect(person).toBeFocused();
});

test("the tiles stay where the person has scrolled them", async ({ page }) => {
  const { room, tile } = await openTried(page);
  const scrolled = () => room.evaluate((box) => box.scrollTop);
  const left = () =>
    room.evaluate((box) => box.scrollHeight - box.clientHeight - box.scrollTop);
  await room.hover();
  await page.mouse.wheel(0, 2000);
  await expect.poll(left).toBeLessThan(1);
  const end = await scrolled();
  expect(end).toBeGreaterThan(0);

  await page.setViewportSize({ width: 1440, height: 480 });
  // The room is lower now, so there is more to scroll than before.
  await expect.poll(left).toBeGreaterThan(10);
  await drawn(page);
  expect(await scrolled()).toBe(end);
  await expect(tile("Home")).toHaveAttribute("aria-current", "page");
  expect(await outOf(room, tile("Home"))).toBeGreaterThan(0);
});

test("a page of a group marks the tile of its group", async ({ page }) => {
  const { plate, tile, heading } = await openTried(page);
  const pages = page.getByTestId("sidebar-flyout");
  await tile("Goods").hover();
  await expect(pages).toHaveAccessibleName("Goods");
  await expect(pages.getByRole("menuitem")).toHaveText(["Cups", "Bowls"]);
  expect((await boxOf(pages)).left).toBeGreaterThanOrEqual(
    (await boxOf(tile("Goods"))).right,
  );

  await pages.getByRole("menuitem", { name: "Cups" }).click();
  await expect(heading).toHaveText("/dashboard/cups");
  await expect(pages).toHaveCount(0);
  await expect(tile("Goods")).toContainClass("active");
  await expect(tile("Goods")).toHaveAttribute("aria-current", "true");
  await expect(plate.locator("[aria-current], .active")).toHaveText("Goods");
});

test("the way to the themes leads from the foot of the menu to the drawer and back", async ({
  page,
}) => {
  const { person } = await open(page);
  const cross = page.getByTestId("rightbar-close");
  await person.click();
  await page
    .getByTestId("profile-menu")
    .getByRole("menuitem", { name: "Theme" })
    .click();
  await expect(cross).toBeFocused();
  await expect(cross).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(person).toBeFocused();
  await expect(cross).toBeHidden();
});
