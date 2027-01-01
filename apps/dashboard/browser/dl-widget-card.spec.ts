import { expect, test, type Locator, type Page } from "@playwright/test";

const CONTENT = ["Twelve cups are ready.", "Three more are in the oven."];

/** Opens a state of the sheet. */
async function open(page: Page, part: string, state: string) {
  await page.goto(`/parts/${part}/${state}`);
  // The part stands alone on the ground of the sheet.
  return page.locator(".min-h-screen > *");
}

/** The place and the size of each. */
const boxesOf = (elements: Locator) =>
  elements.evaluateAll((found) =>
    found.map((element) => {
      const { left, right, top, bottom, width, height } =
        element.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    }),
  );

test("HOME-0001 a card keeps its title and its own id in each of its four faces, and its body has the id of its face", async ({
  page,
}) => {
  for (const { state, face } of [
    { state: "loaded" },
    { state: "loading", face: "skeleton" },
    { state: "empty", face: "empty" },
    { state: "error", face: "error" },
  ]) {
    await open(page, "dl-widget-card", state);
    const card = page.locator("section");
    await expect(card, state).toHaveCount(1);
    await expect(card, state).toHaveAttribute("data-testid", "sheet-card");
    await expect(
      card.getByRole("heading", { name: "Blue cups", exact: true }),
      state,
    ).toBeVisible();

    const ids = await page
      .locator('[data-testid^="sheet-card-"]')
      .evaluateAll((found) =>
        found.map((element) => element.getAttribute("data-testid")),
      );
    expect(ids, state).toEqual(
      face === undefined ? [] : [`sheet-card-${face}`],
    );
    // The body is the second of the two parts of the card.
    const body = card.locator("> *").nth(1).locator("> *");
    if (face === undefined) await expect(body).toHaveText(CONTENT);
    else {
      await expect(body, state).toHaveCount(1);
      await expect(body, state).toHaveAttribute(
        "data-testid",
        `sheet-card-${face}`,
      );
      for (const text of CONTENT)
        await expect(page.getByText(text), state).toHaveCount(0);
    }
    if (state === "loading")
      await expect(card).toHaveAttribute("aria-busy", "true");
    else await expect(card, state).not.toHaveAttribute("aria-busy");
  }
});

test("HOME-0002 a failed card asks once for a press and is busy as long as its caller says so, an empty card calls its own action, and neither draws a second card", async ({
  page,
}) => {
  await open(page, "dl-widget-card", "tried");
  // A button hears a press only once the page has its code.
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Asked 0", { exact: true })).toBeVisible();
  const retry = page.getByTestId("sheet-card-error").getByRole("button");
  await expect(retry).toHaveText("Try again");
  await retry.click();
  await expect(page.getByText("Asked 1", { exact: true })).toBeVisible();
  await expect(retry).toHaveText("Retrying…");
  await expect(retry).toBeDisabled();
  await page.getByRole("button", { name: "Answer" }).click();
  await expect(retry).toHaveText("Try again");
  await expect(retry).toBeEnabled();
  await expect(page.getByText("Asked 1", { exact: true })).toBeVisible();

  await open(page, "dl-widget-card", "empty");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".card")).toHaveCount(1);
  await page.getByRole("button", { name: "Add a cup" }).click();
  await expect(page.getByText("The button was pressed")).toHaveCount(1);

  await open(page, "dl-widget-card", "error");
  await expect(page.getByTestId("error-card")).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(1);
});

test("HOME-0003 a grey row has the frame of a real one and is at most 4 px lower, and a screen reader hears once that the list is loading", async ({
  page,
}) => {
  const real = (await open(page, "dl-list", "rows")).locator("> *");
  expect((await boxesOf(real)).map(({ height }) => height)).toEqual([
    58, 58, 58,
  ]);
  const classes = (await real.first().getAttribute("class")) ?? "";
  await expect(real).toHaveClass([classes, classes, classes]);

  const list = await open(page, "dl-list", "loading");
  const grey = list.locator("> *");
  expect((await boxesOf(grey)).map(({ height }) => height)).toEqual([
    54, 54, 54,
  ]);
  await expect(grey).toHaveClass([classes, classes, classes]);

  const status = page.getByRole("status");
  await expect(status).toHaveCount(1);
  await expect(status).toHaveAccessibleName("People — loading");
  await expect(list.locator(".skeleton")).toHaveCount(3 * 4);
  await expect(list.locator('[aria-hidden="true"] .skeleton')).toHaveCount(
    3 * 4,
  );
});

test("HOME-0004 every grey shape fits into its card on a phone and on a desktop, with the heights and the counts of the one table", async ({
  page,
}) => {
  /** The shapes that stand for the body itself, without the lines beside them. */
  const bodies = [
    { state: "chart", body: ".rounded-box", heights: [260] },
    { state: "rank", body: ".rounded-box", heights: [6, 6, 6, 6, 6] },
    { state: "stack", body: ".skeleton", heights: [40, 40, 40] },
    { state: "grid", body: ".skeleton", heights: [52, 52, 52, 52] },
    { state: "band", body: ".skeleton", heights: [44, 44] },
    { state: "strip", body: ".skeleton", heights: [20] },
  ];
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const expectToFit = async (part: Locator, name: string) => {
      const [edges] = await boxesOf(part);
      const shapes = await boxesOf(part.locator(".skeleton"));
      expect(shapes.length, name).toBeGreaterThan(0);
      for (const { left, right } of shapes) {
        expect(left, name).toBeGreaterThanOrEqual(edges.left);
        expect(right, name).toBeLessThanOrEqual(edges.right);
      }
    };

    for (const { state, body, heights } of bodies) {
      const name = `${state} at ${width}`;
      const part = await open(page, "dl-widget-skeleton", state);
      await expectToFit(part, name);
      const drawn = await boxesOf(part.locator(`.skeleton${body}`));
      expect(
        drawn.map(({ height }) => height),
        name,
      ).toEqual(heights);
    }

    const rows = await open(page, "dl-widget-skeleton", "rows");
    await expectToFit(rows, `rows at ${width}`);
    await expect(rows.getByRole("status").locator("> *")).toHaveCount(5);

    const ring = await open(page, "dl-widget-skeleton", "ring");
    await expectToFit(ring, `ring at ${width}`);
    const [place, lines] = await boxesOf(ring.locator("> * > *"));
    await expect(ring.locator("> * > *").nth(1).locator("> *")).toHaveCount(3);
    if (width === 1440) {
      expect(place.width).toBe(136);
      expect(place.right).toBeLessThan(lines.left);
      expect(place.top).toBeLessThan(lines.top);
      expect(place.bottom).toBeGreaterThan(lines.bottom);
    } else {
      expect(place.width).toBe(112);
      expect(place.bottom).toBeLessThan(lines.top);
    }
  }
});

test("HOME-0005 while newer content is on its way the old one stays readable and is paler, without a grey shape", async ({
  page,
}) => {
  await open(page, "dl-widget-card", "refreshing");
  const body = page.getByTestId("sheet-card").locator("> *").nth(1);
  await expect(body.locator("> p")).toHaveText(CONTENT);
  for (const text of CONTENT) await expect(body.getByText(text)).toBeVisible();
  await expect(body).toHaveCSS("opacity", "0.6");
  await expect(page.locator(".skeleton")).toHaveCount(0);

  await open(page, "dl-widget-card", "loaded");
  await expect(body).toHaveCSS("opacity", "1");
});
