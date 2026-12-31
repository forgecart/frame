import { expect, test, type Page } from "@playwright/test";

/** Each variant on the sheet, with the tone it is drawn in there. */
const VARIANTS = [
  {
    variant: "banner",
    tone: "error",
    classes: "alert items-start gap-3 text-sm alert-error",
  },
  { variant: "card", tone: "error", classes: "card" },
  {
    variant: "inline",
    tone: "error",
    classes: "flex items-start gap-2 py-2 text-sm",
  },
  {
    variant: "floating",
    tone: "warning",
    classes:
      "absolute left-1/2 top-4 z-30 w-80 -translate-x-1/2 rounded-box border border-base-300/60 bg-base-100 p-4 shadow-lg",
  },
];

/** The outer element of the part, which stands alone on the ground of the sheet. */
const outerOf = (page: Page) => page.locator(".min-h-screen > *");

test("DFND-0036 the four variants have their classes: banner, card, line, and the one that floats", async ({
  page,
}) => {
  for (const { variant, classes } of VARIANTS) {
    await page.goto(`/parts/error-state/${variant}`);
    await expect(outerOf(page)).toHaveClass(classes);
  }
  await page.goto("/parts/error-state/banner-warning");
  await expect(outerOf(page)).toHaveClass(
    "alert items-start gap-3 text-sm alert-warning",
  );
  await page.goto("/parts/error-state/card");
  await expect(outerOf(page).locator("> *")).toHaveClass(
    "card-body items-center py-10 text-center",
  );
});

test("DFND-0037 role, id and tone stand on the outer element of each variant", async ({
  page,
}) => {
  for (const { variant, tone } of VARIANTS) {
    await page.goto(`/parts/error-state/${variant}`);
    const outer = outerOf(page);
    await expect(outer).toHaveAttribute("role", "alert");
    await expect(outer).toHaveAttribute("data-testid", `error-${variant}`);
    await expect(outer).toHaveAttribute("data-tone", tone);
  }
});

test("DFND-0034 a fault and a warning have one sign each; it has the colour of the tone but in the banner, whose words have it already", async ({
  page,
}) => {
  for (const [state, classes] of [
    ["banner", "iconify lucide--alert-circle size-4 shrink-0"],
    ["banner-warning", "iconify lucide--triangle-alert size-4 shrink-0"],
    ["card", "iconify lucide--alert-circle size-4 shrink-0 text-error"],
    ["inline", "iconify lucide--alert-circle size-4 shrink-0 text-error"],
    ["floating", "iconify lucide--triangle-alert size-4 shrink-0 text-warning"],
  ]) {
    await page.goto(`/parts/error-state/${state}`);
    const sign = outerOf(page).locator(".iconify").first();
    await expect(sign).toHaveClass(classes);
    await expect(sign).toHaveAttribute("aria-hidden", "true");
  }
});

test("DFND-0039 title, second line and `Try again` stand there; without a second line there is none", async ({
  page,
}) => {
  await page.goto("/parts/error-state/banner");
  await expect(outerOf(page).locator("p")).toHaveText([
    "The products did not load",
    "Check your connection, then try again.",
  ]);
  await expect(outerOf(page).getByRole("button")).toHaveText("Try again");
  await page.goto("/parts/error-state/inline");
  await expect(outerOf(page).locator("p")).toHaveText([
    "Couldn't load the notes",
  ]);
});

test("DFND-0038 the button has the id of its variant and calls once for a press", async ({
  page,
}) => {
  for (const { variant, label, classes } of [
    {
      variant: "banner",
      label: "Try again",
      classes: "btn btn-ghost btn-xs gap-1",
    },
    { variant: "card", label: "Try again", classes: "btn btn-sm gap-1" },
    {
      variant: "inline",
      label: "Try again",
      classes: "btn btn-ghost btn-xs gap-1",
    },
    {
      variant: "floating",
      label: "Load it again",
      classes: "btn btn-sm gap-1",
    },
  ]) {
    await page.goto(`/parts/error-state/${variant}`);
    await page.waitForLoadState("networkidle");
    const button = page.getByTestId(`error-retry-${variant}`);
    await expect(button).toHaveText(label);
    await expect(button).toHaveClass(classes);
    await button.click();
    await expect(page.getByText("The button was pressed")).toHaveCount(1);
  }
  // What nothing on the page can undo offers no button.
  await page.goto("/parts/error-state/banner-warning");
  await expect(outerOf(page)).toBeVisible();
  await expect(outerOf(page).getByRole("button")).toHaveCount(0);
});

test("DFND-0035 while it tries again the button shows the spinner and `Retrying…`, says so to a screen reader and cannot be pressed", async ({
  page,
}) => {
  await page.goto("/parts/error-state/busy");
  await page.waitForLoadState("networkidle");
  const button = page.getByTestId("error-retry-card");
  await expect(button).toHaveText("Retrying…");
  await expect(button.locator(".loading-spinner")).toBeVisible();
  await expect(button.locator(".iconify")).toHaveCount(0);
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).toBeDisabled();
  await button.click({ force: true });
  await expect(page.getByText("The button was pressed")).toHaveCount(0);

  await page.goto("/parts/error-state/card");
  await expect(button).toBeEnabled();
  await expect(button).not.toHaveAttribute("aria-busy");
});
