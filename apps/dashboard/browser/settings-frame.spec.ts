import { expect, test, type Locator, type Page } from "@playwright/test";

/** Opens a state of the sheet, once its page can be used, with what a person meets on it. */
async function open(
  page: Page,
  state: string,
  size: { width: number; height: number },
) {
  await page.setViewportSize(size);
  await page.goto(`/parts/settings/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const menu = page.getByTestId("settings-nav-menu");
  return {
    button: page.getByTestId("settings-nav-switch"),
    menu,
    row: (name: string) => menu.getByRole("link", { name, exact: true }),
    card: page.getByTestId("settings-nav-list"),
  };
}

const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return box;
}

test("SETT-0034 the wheel over a long menu moves its entries, while the head of the page and the card stay in place", async ({
  page,
}) => {
  const { button, card } = await open(page, "long", DESKTOP);
  const box = page.getByTestId("settings-box");
  const heading = page.getByRole("heading", { name: "Settings", exact: true });
  const section = card.getByRole("link", { name: "Section 20", exact: true });
  await expect(button).toBeHidden();

  // The box is 600 px high, and the card ends with it, 16 px under its upper edge when it is pinned.
  await expect
    .poll(async () => Math.abs((await boxOf(card)).height - 584))
    .toBeLessThanOrEqual(1);
  // Whole between the two ends of the list, which fade: then the list has come to rest.
  await expect
    .poll(async () => {
      const ends = await Promise.all(
        ["start", "end"].map((end) =>
          boxOf(card.getByTestId(`dl-scroll-card-more-${end}`).locator("..")),
        ),
      );
      const { y, height } = await boxOf(section);
      return y >= ends[0].y + ends[0].height - 1 && y + height <= ends[1].y + 1;
    })
    .toBe(true);

  const before = {
    heading: await boxOf(heading),
    card: await boxOf(card),
    section: await boxOf(section),
  };
  // `hover` of the test would first scroll the box until the whole list is in sight.
  await page.mouse.move(
    before.section.x + before.section.width / 2,
    before.section.y,
  );
  await page.mouse.wheel(0, 200);
  await expect
    .poll(async () => Math.round(before.section.y - (await boxOf(section)).y))
    .toBe(200);
  expect(await box.evaluate(({ scrollTop }) => scrollTop)).toBe(0);
  expect(await boxOf(heading)).toEqual(before.heading);
  expect(await boxOf(card)).toEqual(before.card);
});

test("SETT-0037 on a phone one button stands above the page with the open entry and its band; opened with Enter the keyboard is on that entry and the arrows go round", async ({
  page,
}) => {
  const { button, menu, row, card } = await open(page, "tried", PHONE);
  await expect(card).toBeHidden();
  await expect(menu).toBeHidden();
  await expect(button.getByText("General", { exact: true })).toBeVisible();
  await expect(button.getByText("Store", { exact: true })).toBeVisible();
  const { y, height } = await boxOf(button);
  const below = await boxOf(page.getByTestId("settings-page"));
  expect(y + height).toBeLessThanOrEqual(below.y);

  await button.press("Enter");
  await expect(menu).toBeVisible();
  await expect(row("General")).toBeFocused();
  for (const [key, name] of [
    ["ArrowUp", "My profile"],
    ["ArrowDown", "General"],
    ["End", "My profile"],
    ["Home", "General"],
  ]) {
    await page.keyboard.press(key);
    await expect(row(name), key).toBeFocused();
  }
  const marked = menu.locator("[aria-current]");
  await expect(marked).toHaveText(["General"]);
  await expect(marked).toHaveAttribute("aria-current", "page");
});

test("SETT-0038 Escape and a press beside the open menu give the keyboard back to the button; a press on an entry opens its page", async ({
  page,
}) => {
  const { button, menu, row } = await open(page, "tried", PHONE);
  for (const close of [
    () => page.keyboard.press("Escape"),
    () => page.mouse.click(195, 800),
  ]) {
    await button.press("Enter");
    await expect(row("General")).toBeFocused();
    await close();
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
  }

  await button.click();
  await row("Domains").click();
  await expect(menu).toBeHidden();
  await expect(button).toContainText("Domains");
  await expect(button).not.toContainText("General");

  // The next time the keyboard goes to the entry that is open now.
  await button.press("Enter");
  await expect(row("Domains")).toBeFocused();
});
