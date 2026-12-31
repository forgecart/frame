import { expect, test } from "@playwright/test";

const CLASSES = {
  page: "flex min-h-80 flex-1 flex-col items-center justify-center px-4 py-16 text-center",
  card: "flex flex-col items-center justify-center px-4 py-10 text-center",
  dashed:
    "flex flex-col items-center justify-center rounded-box border border-dashed border-base-300 px-4 py-10 text-center",
  inline: "py-6 text-center",
};

test("DFND-0028 each variant has its classes and its id on the outer element", async ({
  page,
}) => {
  for (const [variant, classes] of Object.entries(CLASSES)) {
    await page.goto(`/parts/empty-state/${variant}`);
    const box = page.getByTestId(`empty-${variant}`);
    await expect(box).toHaveClass(classes);
    // Alone the page has a box around it, in which it takes the room that is there.
    const outer = variant === "page" ? box.locator("..") : box;
    await expect(outer.locator("..")).toHaveClass("min-h-screen p-6");
  }
});

test("DFND-0027 without a variant it fills the page's middle", async ({
  page,
}) => {
  await page.goto("/parts/empty-state/page");
  const box = page.getByTestId("empty-page");
  const middle = async () => {
    const outer = await box.boundingBox();
    const icon = await box.locator(".iconify").first().boundingBox();
    const button = await box.getByRole("button").boundingBox();
    if (!outer || !icon || !button) throw new Error("It is not drawn.");
    expect(icon.x + icon.width / 2).toBeCloseTo(outer.x + outer.width / 2, 0);
    expect(icon.y - outer.y).toBeCloseTo(
      outer.y + outer.height - (button.y + button.height),
      0,
    );
    return outer.height;
  };
  expect(await middle()).toBeGreaterThanOrEqual(320);

  // In a page that gives it its room it takes all of it.
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.locator(".min-h-screen").evaluate((sheet) => {
    sheet.classList.add("flex", "flex-col");
  });
  expect(await middle()).toBe(900 - 2 * 24);
});

test("DFND-0026 the icon is 48 px on a page, 32 px in a card or a dashed box, and there is none in a line", async ({
  page,
}) => {
  for (const [variant, size] of [
    ["page", 48],
    ["card", 32],
    ["dashed", 32],
  ] as const) {
    await page.goto(`/parts/empty-state/${variant}`);
    const icon = page.getByTestId(`empty-${variant}`).locator("> .iconify");
    expect(await icon.boundingBox(), variant).toMatchObject({
      width: size,
      height: size,
    });
    await expect(icon).toHaveAttribute("aria-hidden", "true");
  }
  await page.goto("/parts/empty-state/inline");
  await expect(page.getByTestId("empty-inline")).toHaveText("No notes yet");
  await expect(page.locator(".iconify")).toHaveCount(0);
});

test("DFND-0033 in a line the title is small and grey", async ({ page }) => {
  await page.goto("/parts/empty-state/inline");
  await expect(page.getByText("No notes yet")).toHaveClass(
    "text-sm text-base-content/50",
  );
  await page.goto("/parts/empty-state/card");
  await expect(page.getByText("No orders yet")).toHaveClass(
    "text-base font-medium text-base-content/70",
  );
});

test("DFND-0031 the second line is grey, and without a text there is no second line", async ({
  page,
}) => {
  await page.goto("/parts/empty-state/page");
  await expect(
    page.getByText("Add the first one, and it shows up here."),
  ).toHaveClass("mx-auto mt-1 max-w-sm text-sm text-base-content/50");
  await expect(page.getByTestId("empty-page").locator("p")).toHaveCount(2);
  await page.goto("/parts/empty-state/card");
  await expect(page.getByTestId("empty-card").locator("p")).toHaveCount(1);
});

test("DFND-0030 the button has its icon, its label and its id, and calls once for a press", async ({
  page,
}) => {
  await page.goto("/parts/empty-state/page");
  await page.waitForLoadState("networkidle");
  const button = page.getByTestId("empty-state-action");
  await expect(button).toHaveText("Add product");
  await expect(button).toHaveClass("btn btn-primary btn-sm mt-4 gap-2");
  await expect(button.locator(".iconify")).toHaveClass(
    "iconify lucide--plus size-4",
  );
  await button.click();
  await expect(page.getByText("The first button was pressed")).toHaveCount(1);
  await expect(page.getByText("The second button was pressed")).toHaveCount(0);
});

test("DFND-0032 a second label brings a second, quiet button with a function of its own", async ({
  page,
}) => {
  await page.goto("/parts/empty-state/page");
  await expect(page.getByTestId("empty-state-action")).toBeVisible();
  await expect(page.getByTestId("empty-state-secondary")).toHaveCount(0);

  await page.goto("/parts/empty-state/two-buttons");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("empty-state-action")).toBeVisible();
  const second = page.getByTestId("empty-state-secondary");
  await expect(second).toHaveText("Import instead");
  await expect(second).toHaveClass("btn btn-ghost btn-xs mt-1");
  await second.click();
  await expect(page.getByText("The second button was pressed")).toHaveCount(1);
  await expect(page.getByText("The first button was pressed")).toHaveCount(0);
});

test("DFND-0029 behind a filter the button is a quiet one and the sign is the one for a search without a hit", async ({
  page,
}) => {
  await page.goto("/parts/empty-state/filtered");
  const button = page.getByTestId("empty-state-action");
  await expect(button).toHaveText("Clear search");
  await expect(button).toHaveClass("btn btn-ghost btn-sm mt-4 gap-2");
  const sign = page.getByTestId("empty-page").locator("> .iconify");
  await expect(sign).toContainClass("lucide--search-x");
  await page.goto("/parts/empty-state/card");
  await expect(
    page.getByTestId("empty-card").locator("> .iconify"),
  ).toContainClass("lucide--inbox");
});
