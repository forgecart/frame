import { expect, test, type Locator, type Page } from "@playwright/test";

/** Between two movements of the mouse that shall both count. */
const STEP_MS = 60;

/** Opens a state of the sheet, once its page can be used, on a clock that the test alone moves. */
async function open(page: Page, state = "tried") {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
  await page.goto(`/parts/sidebar-flyout/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const pages = page.getByTestId("sidebar-flyout");
  return {
    goods: page.getByRole("button", { name: "Goods" }),
    visits: page.getByRole("link", { name: "Visits" }),
    /** The small window with the pages of a group. */
    pages,
    rows: pages.getByRole("menuitem"),
    heading: page.getByRole("heading"),
    frame: page.locator("iframe"),
  };
}

/** The point of a part that lies `right` and `down` of its width and height from its corner. */
async function pointOf(part: Locator, right = 0.5, down = 0.5) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return { x: box.x + right * box.width, y: box.y + down * box.height };
}

async function moveTo(page: Page, { x, y }: { x: number; y: number }) {
  await page.mouse.move(x, y);
}

/** Sends what a browser says of a pointer that comes onto a part, or leaves it, and does not press: two events each time, and React hears the first. */
async function pass(part: Locator, way: "over" | "out", pointerType: string) {
  const [both, own] =
    way === "over"
      ? ["pointerover", "pointerenter"]
      : ["pointerout", "pointerleave"];
  await part.dispatchEvent(both, { pointerType, bubbles: true });
  await part.dispatchEvent(own, { pointerType, bubbles: false });
}

test("DFRM-0057 the pages of a group open 80 ms after the pointer rests on its row and go 200 ms after it has left both; crossing to them at an angle does not lose them", async ({
  page,
}) => {
  const { goods, visits, pages, rows, heading } = await open(page);
  const away = await pointOf(heading);

  async function rest() {
    await moveTo(page, await pointOf(goods));
    await page.clock.runFor(79);
    await expect(pages).toHaveCount(0);
    await page.clock.runFor(1);
    await expect(pages).toHaveAccessibleName("Goods");
  }
  async function goAway() {
    await moveTo(page, away);
    await page.clock.runFor(199);
    await expect(pages).toBeVisible();
    await page.clock.runFor(1);
    await expect(pages).toHaveCount(0);
  }

  // One that only passes by opens nothing.
  await moveTo(page, await pointOf(goods));
  await page.clock.runFor(79);
  await moveTo(page, away);
  await page.clock.runFor(1000);
  await expect(pages).toHaveCount(0);

  await rest();
  await expect(rows).toHaveText(["Cups", "Plates", /^Bowls\s*New$/]);
  await goAway();

  // On the pages it may rest as long as it likes.
  await rest();
  await moveTo(page, await pointOf(rows.first()));
  await page.clock.runFor(1000);
  await expect(pages).toBeVisible();
  await goAway();

  // The way to the last row leads over the other group, and takes longer there than a window stays.
  await rest();
  const from = await pointOf(goods);
  const crossed = await pointOf(visits, 0.6, 0.2);
  const end = await pointOf(visits, 0.95, 0.7);
  await page.clock.runFor(STEP_MS);
  await moveTo(page, { x: from.x + 2, y: from.y + 8 });
  for (let step = 0; step <= 4; step += 1) {
    await page.clock.runFor(STEP_MS);
    await moveTo(page, {
      x: crossed.x + (step / 4) * (end.x - crossed.x),
      y: crossed.y + (step / 4) * (end.y - crossed.y),
    });
    await expect(pages).toHaveAccessibleName("Goods");
  }
  expect(await visits.evaluate((tile) => tile.matches(":hover"))).toBe(true);
  await page.clock.runFor(199);
  await expect(pages).toHaveAccessibleName("Goods");
  await moveTo(page, await pointOf(rows.last()));
  await page.clock.runFor(1000);
  await expect(pages).toHaveAccessibleName("Goods");
  await goAway();

  // Where it stops on the way, it meant the other group.
  await rest();
  await page.clock.runFor(STEP_MS);
  await moveTo(page, { x: from.x + 2, y: from.y + 8 });
  await page.clock.runFor(STEP_MS);
  await moveTo(page, crossed);
  await page.clock.runFor(199);
  await expect(pages).toHaveAccessibleName("Goods");
  await page.clock.runFor(1);
  await expect(pages).toHaveAccessibleName("Visits");
});

test("DFRM-0058 a press holds it open until the next press, a press elsewhere, Escape, or the window losing the focus", async ({
  page,
}) => {
  const { goods, pages, heading, frame } = await open(page);
  const away = await pointOf(heading, 0.5, 3);

  async function press() {
    await goods.click();
    await expect(goods).toHaveAttribute("aria-expanded", "true");
    await expect(goods).toHaveAttribute("aria-controls", "fc-sidebar-flyout");
    await moveTo(page, away);
    await page.clock.runFor(1000);
    await expect(pages).toBeVisible();
  }
  async function expectClosed() {
    await expect(pages).toHaveCount(0);
    await expect(goods).toHaveAttribute("aria-expanded", "false");
    await expect(goods).not.toHaveAttribute("aria-controls");
  }

  await press();
  await goods.click();
  await expectClosed();

  // A press on the window itself is none elsewhere.
  await press();
  await pages.locator("p").click();
  await expect(pages).toBeVisible();
  await heading.click();
  await expectClosed();

  await press();
  await page.keyboard.press("Escape");
  await expectClosed();

  // Another app that comes to the front closes nothing, a frame that takes the focus does.
  await press();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(pages).toBeVisible();
  await frame.click();
  await expectClosed();
});

test("DFRM-0059 with the keyboard the arrows walk through the rows and round, Home and End go to the ends, Escape and the left arrow lead back to the button", async ({
  page,
}) => {
  const { goods, visits, pages, rows } = await open(page);
  const [cups, plates, bowls] = [rows.nth(0), rows.nth(1), rows.nth(2)];

  await goods.focus();
  for (const [opens, leadsBack] of [
    ["ArrowRight", "Escape"],
    ["Enter", "ArrowLeft"],
    ["Space", "Escape"],
  ]) {
    await page.keyboard.press(opens);
    await expect(cups, opens).toBeFocused();
    await page.keyboard.press(leadsBack);
    await expect(pages, leadsBack).toHaveCount(0);
    await expect(goods, leadsBack).toBeFocused();
  }

  await page.keyboard.press("ArrowRight");
  for (const [key, row] of [
    ["ArrowDown", plates],
    ["ArrowDown", bowls],
    ["ArrowDown", cups],
    ["ArrowUp", bowls],
    ["ArrowUp", plates],
    ["Home", cups],
    ["End", bowls],
  ] as const) {
    await page.keyboard.press(key);
    await expect(row, key).toBeFocused();
  }

  // The focus that goes on past the last row takes the pages with it.
  await page.keyboard.press("Tab");
  await expect(visits).toBeFocused();
  await expect(pages).toHaveCount(0);

  // Pages that the mouse has opened are walked from the button.
  await goods.focus();
  await moveTo(page, await pointOf(goods));
  await page.clock.runFor(80);
  await expect(pages).toBeVisible();
  await expect(goods).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(cups).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(goods).toBeFocused();

  // On a link Enter opens its page, so its pages have the arrow alone.
  await visits.focus();
  await page.keyboard.press("ArrowRight");
  await expect(pages).toHaveAccessibleName("Visits");
  await expect(rows.first()).toBeFocused();
});

test("DFRM-0060 a finger opens it by a press alone, and the page that opens then takes the focus", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, hasTouch: true });
  const { goods, visits, pages, heading } = await open(page);
  async function tap(part: Locator) {
    const { x, y } = await pointOf(part);
    await page.touchscreen.tap(x, y);
  }

  await pass(goods, "over", "touch");
  await page.clock.runFor(1000);
  await expect(pages).toHaveCount(0);
  await pass(goods, "out", "touch");
  await page.clock.runFor(1000);
  await expect(pages).toHaveCount(0);
  // The same way of a mouse is heard.
  await pass(goods, "over", "mouse");
  await page.clock.runFor(80);
  await expect(pages).toBeVisible();
  await pass(goods, "out", "mouse");
  await page.clock.runFor(200);
  await expect(pages).toHaveCount(0);

  await tap(goods);
  await expect(pages).toHaveAccessibleName("Goods");
  await page.clock.runFor(1000);
  await expect(pages).toBeVisible();
  await tap(goods);
  await expect(pages).toHaveCount(0);

  await tap(visits);
  await expect(heading).toHaveText("/dashboard/visits");
  await expect(heading).toBeFocused();
  await page.clock.runFor(1000);
  await expect(pages).toHaveAccessibleName("Visits");
  await page.close();
});

test("a group with a page of its own opens that page at a press", async ({
  page,
}) => {
  const { visits, pages, rows, heading } = await open(page);
  await expect(visits).toHaveAttribute("href", "/dashboard/visits");
  await moveTo(page, await pointOf(visits));
  await page.clock.runFor(80);
  await expect(pages).toHaveAccessibleName("Visits");
  await visits.click();
  await expect(heading).toHaveText("/dashboard/visits");
  await expect(heading).toBeFocused();
  await expect(pages).toHaveCount(0);
  // They do not come back before the mouse has left the group.
  await page.clock.runFor(1000);
  await expect(pages).toHaveCount(0);

  // A row leads to its own address, with what it asks for.
  await moveTo(page, await pointOf(heading));
  await moveTo(page, await pointOf(visits));
  await page.clock.runFor(80);
  await rows.getByText("By day").click();
  await expect(heading).toHaveText("/dashboard/visits?view=day");
  await expect(pages).toHaveCount(0);

  await moveTo(page, await pointOf(heading));
  await visits.focus();
  await moveTo(page, await pointOf(visits));
  await page.clock.runFor(80);
  await expect(pages).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(heading).toHaveText("/dashboard/visits");
  await expect(heading).toBeFocused();
  await expect(pages).toHaveCount(0);
});

test("one group is open at a time", async ({ page }) => {
  const { goods, visits, pages } = await open(page);
  await moveTo(page, await pointOf(goods));
  await page.clock.runFor(80);
  await expect(pages).toHaveAccessibleName("Goods");

  await page.clock.runFor(STEP_MS);
  await moveTo(page, await pointOf(goods, 0.5, 0.8));
  await page.clock.runFor(STEP_MS);
  await moveTo(page, await pointOf(visits));
  await expect(pages).toHaveCount(1);
  await expect(pages).toHaveAccessibleName("Visits");
  await expect(visits).toHaveAttribute("aria-expanded", "true");
  await expect(goods).toHaveAttribute("aria-expanded", "false");
});

test("the open page is marked at its group and at its row", async ({
  page,
}) => {
  const shown = await open(page, "open");
  await expect(shown.goods).toHaveAttribute("aria-current", "true");
  await expect(shown.goods).toContainClass("active");
  await expect(shown.visits).not.toHaveAttribute("aria-current");
  await expect(shown.pages.locator("[aria-current=page]")).toHaveText("Plates");
  await expect(shown.pages.locator(".active")).toHaveText("Plates");

  // It is the group's own page.
  const closed = await open(page, "closed");
  await expect(closed.visits).toHaveAttribute("aria-current", "page");
  await expect(closed.visits).toContainClass("active");
  await expect(closed.goods).not.toHaveAttribute("aria-current");
});
