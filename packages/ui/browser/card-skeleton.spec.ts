import { expect, test, type Page } from "@playwright/test";

/** The card of a state of the sheet, and the place and the size of each grey shape in it. */
async function open(page: Page, state: string, preset = state) {
  await page.goto(`/parts/card-skeleton/${state}`);
  const card = page.getByTestId(`card-skeleton-${preset}`);
  const shapes = await card.locator(".skeleton").evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
  return { card, shapes };
}

const sizesOf = (shapes: { width: number; height: number }[]) =>
  shapes.map(({ width, height }) => [width, height]);

test("DFND-0052 each of the six is a card of its own and says to a screen reader that it is busy", async ({
  page,
}) => {
  for (const preset of ["kpi", "chart", "stack", "rank", "grid", "band"]) {
    const { card } = await open(page, preset);
    await expect(card).toHaveClass("card");
    await expect(card).toHaveRole("status");
    await expect(card).toHaveAttribute("aria-busy", "true");
    await expect(card.locator("> .card-body")).toHaveClass(
      "card-body gap-3 p-4",
    );
    await expect(page.getByRole("status")).toHaveCount(1);
  }
});

test("DFND-0054 `kpi`: a number of 96 by 32 px over a thin line", async ({
  page,
}) => {
  const { shapes } = await open(page, "kpi");
  expect(sizesOf(shapes)).toEqual([
    [96, 32],
    [96, 8],
  ]);
  expect(shapes[1].x).toBe(shapes[0].x);
  expect(shapes[1].y).toBe(shapes[0].y + 32 + 12);
});

test("DFND-0051 `chart`: one shape of 260 px", async ({ page }) => {
  const { card, shapes } = await open(page, "chart");
  const label = await card.getByTestId("card-label").boundingBox();
  // It is as wide as what the card leaves for it.
  expect(sizesOf(shapes)).toEqual([[label?.width, 260]]);
});

test("DFND-0056 the stack has three rows of 40 px, or as many as asked for", async ({
  page,
}) => {
  for (const { state, rows } of [
    { state: "stack", rows: 3 },
    { state: "five-rows", rows: 5 },
  ]) {
    const { shapes } = await open(page, state, "stack");
    // The first shape is the line for the label.
    const drawn = shapes.slice(1);
    expect(
      drawn.map(({ y, height }) => [y - drawn[0].y, height]),
      state,
    ).toEqual(Array.from({ length: rows }, (_, row) => [row * (40 + 12), 40]));
  }
});

test("DFND-0055 `rank`: five pairs of a label and a value, each over a bar of 6 px", async ({
  page,
}) => {
  const { shapes } = await open(page, "rank");
  const drawn = shapes.slice(1);
  expect(drawn).toHaveLength(5 * 3);
  for (let row = 0; row < 5; row += 1) {
    const [label, value, bar] = drawn.slice(3 * row, 3 * row + 3);
    expect(sizesOf([label, value])).toEqual([
      [176, 8],
      [80, 8],
    ]);
    expect(value.y).toBe(label.y);
    expect(label.x).toBe(bar.x);
    expect(value.x + value.width).toBe(bar.x + bar.width);
    expect(bar.y).toBe(label.y + 8 + 6);
    expect(bar.height).toBe(6);
  }
});

test("DFND-0053 `grid`: four rows of 52 px", async ({ page }) => {
  const { shapes } = await open(page, "grid");
  const drawn = shapes.slice(1);
  expect(drawn.map(({ y, height }) => [y - drawn[0].y, height])).toEqual(
    [0, 1, 2, 3].map((row) => [row * (52 + 12), 52]),
  );
});

test("DFND-0050 `band`: two shapes stand side by side, 44 px high", async ({
  page,
}) => {
  const { shapes } = await open(page, "band");
  const [first, second, ...others] = shapes.slice(1);
  expect(others).toEqual([]);
  expect(sizesOf([first, second])).toEqual([
    [240, 44],
    [128, 44],
  ]);
  expect(second.y).toBe(first.y);
  expect(second.x).toBe(first.x + 240 + 8);
});

test("DFND-0057 a label that is known stands there from the start, without one a line holds its place", async ({
  page,
  request,
}) => {
  const sent = await request.get("/parts/card-skeleton/kpi");
  expect(await sent.text()).toContain("Sales today");
  const { card } = await open(page, "kpi");
  await expect(card.getByTestId("card-label")).toHaveText("Sales today");

  const without = await open(page, "stack");
  await expect(without.card.getByTestId("card-label")).toHaveCount(0);
  const [line, row] = without.shapes;
  expect(line.height).toBe(16);
  expect(line.width).toBeCloseTo(0.4 * row.width, 1);
  expect(line.y).toBeLessThan(row.y);
});
