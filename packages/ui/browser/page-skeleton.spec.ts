import { expect, test } from "@playwright/test";

/** Each layout in a page of 1392 px: the level of its head, and how wide its columns are. */
const LAYOUTS = [
  { layout: "detail-8-4", level: "page", main: 920, side: 448 },
  { layout: "detail-3-2", level: "page", main: 825.6, side: 542.4 },
  { layout: "form-stack", level: "page", main: 1392 },
  { layout: "settings-card", level: "section", main: 1392 },
];

test("DFND-0074 the outline of a page has the four layouts of today, with the head or without, and as many cards as asked for", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const outline = page.getByTestId("page-skeleton");
  const head = page.getByTestId("page-header");
  const columns = outline.locator("> div > div");
  for (const { layout, level, main, side } of LAYOUTS) {
    for (const { state, cards, heads } of [
      { state: layout, cards: 2, heads: 1 },
      { state: `${layout}-without-head`, cards: 4, heads: 0 },
    ]) {
      await page.goto(`/parts/page-skeleton/${state}`);
      await expect(outline).toHaveRole("status");
      await expect(outline).toHaveAttribute("aria-busy", "true");
      await expect(outline.locator("> .sr-only")).toHaveText(
        "Loading this page…",
      );
      await expect(head, state).toHaveCount(heads);
      if (heads > 0) {
        await expect(head).toHaveAttribute("data-level", level);
        await expect(head).toHaveAttribute("aria-busy", "true");
      }

      // Each card of the main column has two rows.
      await expect(columns, state).toHaveCount(side === undefined ? 1 : 2);
      const mainCards = columns.first().locator("> *");
      await expect(mainCards, state).toHaveCount(cards);
      for (const card of await mainCards.all()) {
        await expect(card).toHaveAttribute(
          "data-testid",
          "card-skeleton-stack",
        );
        await expect(card.locator(".skeleton")).toHaveCount(1 + 2);
      }
      const mainBox = await columns.first().boundingBox();
      expect(mainBox?.width, state).toBeCloseTo(main, 1);
      if (side === undefined) continue;

      // Beside it stand a card of one row and a number.
      const sideBox = await columns.last().boundingBox();
      expect(sideBox?.width, state).toBeCloseTo(side, 1);
      expect(sideBox?.y).toBe(mainBox?.y);
      const [stack, kpi, ...others] = await columns.last().locator("> *").all();
      expect(others).toEqual([]);
      await expect(stack).toHaveAttribute("data-testid", "card-skeleton-stack");
      await expect(stack.locator(".skeleton")).toHaveCount(1 + 1);
      await expect(kpi).toHaveAttribute("data-testid", "card-skeleton-kpi");
    }
  }
});

test("the two columns stand one below the other in a page that is narrow, however wide the window is", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/parts/page-skeleton/detail-8-4");
  await page.locator(".min-h-screen").evaluate((sheet) => {
    sheet.style.width = "700px";
  });
  const columns = page.getByTestId("page-skeleton").locator("> div > div");
  const main = await columns.first().boundingBox();
  const side = await columns.last().boundingBox();
  if (!main || !side) throw new Error("It is not drawn.");
  expect(main.width).toBe(700 - 2 * 24);
  expect(side).toMatchObject({
    x: main.x,
    y: main.y + main.height + 24,
    width: main.width,
  });
});
