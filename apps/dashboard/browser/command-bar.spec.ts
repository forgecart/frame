import { expect, test, type Locator, type Page } from "@playwright/test";

const DESKTOP = { width: 1440, height: 900 };
const TABLET = { width: 834, height: 1112 };
const PHONE = { width: 390, height: 844 };
/** One where no menu stands beside the pages. */
const SMALL = { width: 1000, height: 800 };
const LARGE = { width: 1200, height: 800 };

/** Opens a state of the sheet in a window of this size, once its page can be used. */
async function open(page: Page, state: string, size = DESKTOP) {
  await page.setViewportSize(size);
  await page.goto(`/parts/command-bar/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const bar = page.getByTestId("command-bar");
  return {
    bar,
    row: page.locator(".fc-command-bar-row"),
    /** The first, the middle and the last; the glass behind them is none. */
    cells: bar.locator("> :not([aria-hidden])"),
    column: page.locator("#layout-content"),
    menu: page.getByRole("button", { name: "Navigation" }),
    veil: page.getByTestId("phone-menu-veil"),
    text: page.getByRole("textbox", { name: "Text" }),
    button: (name: string) => page.getByRole("button", { name, exact: true }),
  };
}

async function boxOf(part: Locator) {
  const { x, y, width, height } = await part.evaluate((element) =>
    element.getBoundingClientRect().toJSON(),
  );
  return { left: x, right: x + width, top: y, foot: y + height, width, height };
}

test("DFRM-0071 a free place draws nothing and takes no room; one that is filled stands in its cell, the conversation in the middle, change log before Publish", async ({
  page,
}) => {
  for (const size of [DESKTOP, TABLET]) {
    const { bar, cells } = await open(page, "rest", size);
    await expect(cells).toHaveCount(3);
    await expect(cells.nth(1).locator("*")).toHaveCount(0);
    const gap = await bar.evaluate(
      (element) => parseFloat(getComputedStyle(element).columnGap) || 0,
    );
    const first = await boxOf(cells.nth(0));
    const middle = await boxOf(cells.nth(1));
    const last = await boxOf(cells.nth(2));
    expect(middle.left).toBeCloseTo(first.right + gap, 1);
    expect(middle.right).toBeCloseTo(last.left - gap, 1);
  }

  const { bar, cells, button } = await open(page, "filled");
  // On a desktop the cells reach the plate's sides: what stands in them keeps the room.
  await expect(bar).toHaveCSS("padding-left", "0px");
  await expect(bar).toHaveCSS("padding-right", "0px");
  const middle = cells.nth(1);
  await expect(middle.locator("> *")).toHaveCount(2);
  await expect(middle.getByRole("button")).toHaveText(["Changes", "Publish"]);
  const conversation = await boxOf(middle.locator(".rounded-box"));
  const changes = await boxOf(button("Changes"));
  const publish = await boxOf(button("Publish"));
  expect(conversation.width).toBeGreaterThan(500);
  expect(changes.left).toBeGreaterThanOrEqual(conversation.right);
  expect(publish.left).toBeGreaterThanOrEqual(changes.right);
  expect(publish.right).toBeLessThanOrEqual((await boxOf(middle)).right);
});

test("DFRM-0073 the button for the menu is there below 1024 px alone, and a window that grows closes the open menu", async ({
  page,
}) => {
  const { menu, row, veil } = await open(page, "rest", SMALL);
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  for (const [width, count] of [
    [1024, 1],
    [1025, 0],
    [1200, 0],
  ] as const) {
    await page.setViewportSize({ ...SMALL, width });
    await expect(menu, `${width} px`).toHaveCount(count);
  }

  await page.setViewportSize(SMALL);
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(row).toHaveAttribute("data-nav-open", "");
  await expect(veil).toHaveCSS("opacity", "1");

  await page.setViewportSize(LARGE);
  await expect(menu).toHaveCount(0);
  await expect(row).not.toHaveAttribute("data-nav-open");
  await page.setViewportSize(SMALL);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(row).not.toHaveAttribute("data-nav-open");
});

test("DFRM-0074 the last line of a page can be scrolled above the bar, also when the bar gets higher", async ({
  page,
}) => {
  for (const size of [DESKTOP, TABLET, PHONE]) {
    const { bar, column, button } = await open(page, "tried", size);
    const last = page.getByText("Line 60", { exact: true });
    /** The room between the last line and the bar. The page hears of the bar's height with the next frame. */
    const scrolledToEnd = async () => {
      await column.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      return (await boxOf(bar)).top - (await boxOf(last)).foot;
    };
    await expect.poll(scrolledToEnd, `${size.width} px`).toBeGreaterThan(0);
    // The page runs on under the bar, down to the foot of the window.
    expect((await boxOf(column)).foot).toBe(size.height);

    const { height } = await boxOf(bar);
    await button("Grow").click();
    await expect
      .poll(async () => (await boxOf(bar)).height)
      .toBeGreaterThan(height + 100);
    await expect.poll(scrolledToEnd, `${size.width} px`).toBeGreaterThan(0);
  }
});

test("a press on the page or on the bar closes the menu", async ({ page }) => {
  const { bar, menu, veil, text } = await open(page, "tried", SMALL);
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await veil.click({ position: { x: 500, y: 100 } });
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await bar.click({ position: { x: 300, y: 3 } });
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  // The button itself opens and closes it.
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  // Not every browser takes the focus to a button that is pressed, so this press does not.
  await text.focus();
  await expect(text).toBeFocused();
  await menu.evaluate((element: HTMLElement) => element.click());
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(text).not.toBeFocused();
});

test("a question over the page darkens the row of the bar too", async ({
  page,
}) => {
  const { row, button } = await open(page, "tried");
  await expect(row).not.toHaveAttribute("data-under-modal");
  for (const answer of ["confirm-modal-cancel", "confirm-modal-confirm"]) {
    await button("Ask").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(row).toHaveAttribute("data-under-modal", "");
    await page.getByTestId(answer).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(row).not.toHaveAttribute("data-under-modal");
  }
});

test("a tool that goes leaves its room to the others", async ({ page }) => {
  const { button } = await open(page, "tried");
  const hammer = page.getByText("Hammer", { exact: true });
  /** The place of the tool, which opens and closes. */
  const place = hammer.locator("..");
  const widthOf = async (part: Locator) => (await boxOf(part)).width;

  const own = await widthOf(place);
  const beside = await widthOf(button("Grow"));
  expect(own).toBeGreaterThan(0);
  await button("Tool").focus();
  await page.keyboard.press("Tab");
  await expect(hammer).toBeFocused();

  await button("Tool").click();
  await expect.poll(() => widthOf(place)).toBe(0);
  await expect(hammer).toBeHidden();
  expect(await widthOf(button("Grow"))).toBeCloseTo(beside + own, 1);
  await button("Tool").focus();
  await page.keyboard.press("Tab");
  await expect(hammer).not.toBeFocused();

  await button("Tool").click();
  await expect.poll(() => widthOf(place)).toBeCloseTo(own, 1);
  await expect(hammer).toBeVisible();
  await button("Tool").focus();
  await page.keyboard.press("Tab");
  await expect(hammer).toBeFocused();
});

test("on a phone the bar leaves the way to the site to the menu", async ({
  page,
  browser,
  baseURL,
}) => {
  const { bar, cells } = await open(page, "rest", TABLET);
  const icon = bar.locator(".lucide--external-link");
  await expect(cells).toHaveCount(3);
  await expect(icon).toBeVisible();
  await page.setViewportSize(PHONE);
  await expect(cells).toHaveCount(2);
  await expect(icon).toHaveCount(0);

  // Nor does it flash in what the server sends, which knows no width.
  const sent = await browser.newPage({
    baseURL,
    viewport: PHONE,
    javaScriptEnabled: false,
  });
  await sent.goto("/parts/command-bar/rest");
  await expect(sent.getByTestId("command-bar")).toBeVisible();
  await expect(sent.locator(".lucide--external-link")).toBeHidden();
  await sent.close();
});
