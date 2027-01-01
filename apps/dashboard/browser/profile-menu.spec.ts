import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

/** What Gravatar is asked for: the SHA-256 of `mira@shop.example`. */
const MIRA =
  "https://www.gravatar.com/avatar/c729d28b25cff6ff1b6e91cab0728081b649453e0f273d63c2f3c26dee2e08db?d=404&s=160";

const PICTURE = readFileSync(
  join(import.meta.dirname, "../public/apple-touch-icon.png"),
);

/** Answers in the place of every address outside of this computer, so that no test asks one: those in `known` have a picture, the others none. */
async function standInForOthers(page: Page, known: string[]) {
  await page.route(
    (address) => address.hostname !== "127.0.0.1",
    (route) =>
      known.includes(route.request().url())
        ? route.fulfill({ contentType: "image/png", body: PICTURE })
        : route.fulfill({ status: 404 }),
  );
}

/** Opens a state of the sheet, once its page can be used. Gravatar has the pictures in `known` alone. */
async function open(page: Page, state: string, known: string[] = []) {
  await standInForOthers(page, known);
  await page.goto(`/parts/profile-menu/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const menu = page.getByTestId("profile-menu");
  return {
    html: page.locator("html"),
    /** The button with the person's picture. */
    button: page.getByTestId("profile-menu-trigger"),
    menu,
    row: (name: string) =>
      menu.getByRole("menuitem", { name: new RegExp(`^${name}`) }),
    layout: (name: string) => menu.getByRole("menuitemradio", { name }),
  };
}

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return { ...box, right: box.x + box.width, foot: box.y + box.height };
}

test("DFRM-0061 the menu shows the person's picture, or the initials where there is none, the address and today's rows in today's order; a row whose page is not there is missing", async ({
  page,
}) => {
  const help = "Help (opens in a new tab)";
  const common = [help, "Stream", "Classic", "Theme"];
  for (const [state, rows] of [
    ["tile-open", ["Settings", ...common, "My profile", "Sign out"]],
    ["phone-open", [...common, "Sign out"]],
  ] as const) {
    const { button, menu } = await open(page, state);
    await expect(button.getByText("MS", { exact: true }), state).toBeVisible();
    await expect(button.locator("img"), state).toHaveCount(0);
    await expect(menu, state).toHaveAccessibleName(
      "Signed in as mira@shop.example",
    );
    await expect(menu.locator("p, [role^=menuitem]"), state).toHaveText([
      "mira@shop.example",
      ...rows,
    ]);
  }

  const { button } = await open(page, "tile-open", [MIRA]);
  const picture = button.locator("img");
  await expect(picture).toHaveAttribute("src", MIRA);
  await expect(picture).toHaveJSProperty("naturalWidth", 180);
  await expect(button.getByText("MS", { exact: true })).toHaveCount(0);
});

test("DFRM-0062 signing out asks when a page holds something; after a yes the browser goes to /_forgecart/sign-out with a full load, and nothing of the person is left in its memory", async ({
  page,
}) => {
  const kept = () =>
    page.evaluate(() => ({
      value: (window as { kept?: string }).kept,
      shop: localStorage.getItem("fc-store-name"),
    }));
  const { button, menu, row } = await open(page, "tried");
  await page.evaluate(() => {
    (window as { kept?: string }).kept = "Mira";
    localStorage.setItem("fc-store-name", "shop-1 Blue Cups");
  });
  const address = page.url();
  const question = page.getByRole("alertdialog", { name: "Leave this page?" });
  await page
    .getByRole("checkbox", { name: "The page holds something" })
    .check();

  await button.click();
  await row("Sign out").click();
  await expect(question).toBeVisible();
  await expect(menu).toHaveCount(0);
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(button).toBeFocused();
  expect(page.url()).toBe(address);
  expect(await kept()).toEqual({ value: "Mira", shop: "shop-1 Blue Cups" });

  await button.click();
  await row("Sign out").click();
  await question.getByRole("button", { name: "Leave" }).click();
  await page.waitForURL("/_forgecart/sign-out");
  expect(await kept()).toEqual({ value: undefined, shop: null });
});

test("DFRM-0063 the layout is switched in the menu and in the drawer, and both show the one in use", async ({
  page,
}) => {
  const { html, button, menu, row, layout } = await open(page, "tried");
  const drawer = page.locator(".drawer-side");

  await button.click();
  await expect(layout("Stream")).toHaveAttribute("aria-checked", "true");
  // The one in use is no switch.
  await layout("Stream").click();
  await expect(menu).toBeVisible();
  await layout("Classic").click();
  await expect(menu).toHaveCount(0);
  await expect(html).toHaveAttribute("data-layout", "classic");

  await button.click();
  await expect(layout("Classic")).toHaveAttribute("aria-checked", "true");
  await expect(layout("Stream")).toHaveAttribute("aria-checked", "false");
  await row("Theme").click();
  await expect(page.getByTestId("rightbar-close")).toBeFocused();
  await expect(drawer.getByRole("button", { name: "Classic" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await drawer.getByRole("button", { name: "Stream" }).click();
  await expect(html).toHaveAttribute("data-layout", "stream");

  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await button.click();
  await expect(layout("Stream")).toHaveAttribute("aria-checked", "true");
  await expect(layout("Classic")).toHaveAttribute("aria-checked", "false");
});

test("the theme leads to the drawer, and from there the keyboard comes back to the button", async ({
  page,
}) => {
  const { button, menu, row } = await open(page, "tried");
  const close = page.getByTestId("rightbar-close");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(row("Help")).toBeFocused();
  await row("Theme").press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(close).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(close).toBeHidden();
  await expect(button).toBeFocused();
});

test("in the menu of a phone it opens above its tile, by a press alone", async ({
  page,
}) => {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
  const { button, menu, row } = await open(page, "phone-open");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await button.hover();
  await page.clock.runFor(1000);
  await expect(menu).toHaveCount(0);

  await button.click();
  await expect(row("Help")).toBeFocused();
  expect((await boxOf(menu)).foot).toBeLessThanOrEqual((await boxOf(button)).y);
});

test("on a page of the settings the button is marked, and in the menu the row of that page alone", async ({
  page,
}) => {
  const { button, menu, row } = await open(page, "in-settings");
  await expect(button).toHaveAttribute("aria-current", "true");
  await expect(button).toContainClass("active");

  await button.click();
  await expect(row("My profile")).toHaveAttribute("aria-current", "page");
  await expect(row("Settings")).not.toHaveAttribute("aria-current");
  await expect(menu.locator(".active")).toHaveText("My profile");
});

test("until it is known who is signed in a figure stands in the button", async ({
  page,
}) => {
  const { button, menu } = await open(page, "nobody-yet");
  await expect(button.locator(".lucide--user")).toBeVisible();
  await expect(button).toHaveText("Settings");

  await button.click();
  await expect(menu).toHaveAccessibleName("Settings and help");
  await expect(menu.locator("p")).toHaveCount(0);
});

test("the tile keeps off the edge of the plate", async ({ page }) => {
  const { button } = await open(page, "tile");
  const tile = await boxOf(button);
  const plate = await boxOf(page.locator("#layout-sidebar"));
  expect({
    left: tile.x - plate.x,
    right: plate.right - tile.right,
    foot: plate.foot - tile.foot,
  }).toEqual({ left: 5, right: 5, foot: 6 });
});
