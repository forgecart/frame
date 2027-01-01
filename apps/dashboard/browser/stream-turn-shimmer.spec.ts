import { expect, test } from "@playwright/test";

test("the grey shapes fill the height the page had, with one row at least and sixteen at most", async ({
  page,
}) => {
  await page.goto("/parts/stream-turn-shimmer/heights");
  const outlines = page.getByTestId("stream-turn-shimmer");
  await expect(outlines).toHaveCount(4);
  const rows = await outlines.evaluateAll((elements) =>
    elements.map(
      (element) =>
        [...element.querySelectorAll(".skeleton")].filter(
          (shape) => shape.getBoundingClientRect().height === 40,
        ).length,
    ),
  );
  // Never measured, then 130, 500 and 3,000 px high.
  expect(rows).toEqual([6, 1, 7, 16]);
});

test("a page that waits for another says for which, and leads there or is drawn in its place", async ({
  page,
}) => {
  await page.goto("/parts/stream-turn-shimmer/waits");
  const note = page.getByRole("note");
  await expect(note.locator("p")).toHaveText(
    "This page is not drawn: Blue cup is open with what you typed into it, and the two share their data.",
  );
  await expect(page.getByTestId("stream-turn-shimmer-title")).toHaveText(
    "Red plate",
  );
  await expect(
    page.getByText("Drawn: Blue cup", { exact: true }),
  ).toBeVisible();

  const goneTo = page.getByText("Gone to: Blue cup", { exact: true });
  await expect(goneTo).toHaveCount(0);
  await note.getByRole("button", { name: "Go to Blue cup" }).click();
  await expect(goneTo).toBeVisible();
  await expect(note).toBeVisible();

  await note
    .getByRole("button", { name: "Open this page and drop what I typed there" })
    .click();
  await expect(
    page.getByText("Drawn: Red plate", { exact: true }),
  ).toBeVisible();
  await expect(note).toHaveCount(0);
});

test("the outline says which page it is, and is no heading", async ({
  page,
}) => {
  await page.goto("/parts/stream-turn-shimmer/far");
  const outline = page.getByTestId("stream-turn-shimmer");
  await expect(outline.locator(".skeleton").first()).toBeVisible();
  // All that a screen reader meets: no heading, no grey shape and no note.
  await expect(outline).toMatchAriaSnapshot(`
    - /children: equal
    - paragraph: Goods
    - paragraph: Blue cup
  `);
  await expect(page.getByRole("heading")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByRole("note")).toHaveCount(0);
});
