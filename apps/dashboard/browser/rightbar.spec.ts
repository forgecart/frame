import { expect, test, type Page } from "@playwright/test";

/** Opens the drawer's page of the sheet, once it can be used. The drawer is closed. */
async function open(page: Page) {
  await page.goto("/parts/rightbar/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const theme = page.getByRole("button", { name: "Theme", exact: true });
  const cross = page.getByTestId("rightbar-close");
  return {
    html: page.locator("html"),
    /** The button that opens the drawer. */
    theme,
    cross,
    drawer: page.locator(".drawer-side"),
    /** The small pictures of the themes, seen or not. */
    pictures: page.locator('[data-testid^="theme-option-"]'),
    async openDrawer() {
      await theme.click();
      await expect(cross).toBeFocused();
    },
  };
}

test("DFRM-0064 the drawer takes the focus, Escape closes it alone, and the focus is back on the button; it offers three themes and no corners, borders or glass", async ({
  page,
}) => {
  const { theme, cross, drawer, openDrawer } = await open(page);
  await expect(cross).toBeHidden();
  await openDrawer();
  await expect(cross).toHaveAccessibleName("Close theme");

  const offered = drawer.getByRole("group").getByRole("button");
  await expect(offered).toHaveCount(3);
  for (const [index, name] of ["Frosted", "Obsidian", "System"].entries())
    await expect(offered.nth(index)).toHaveAccessibleName(name);
  for (const words of ["Glass effect", "Corner radius", "Border width"])
    await expect(drawer).not.toContainText(words);

  await page.keyboard.press("Escape");
  await expect(theme).toBeFocused();
  await expect(cross).toBeHidden();
  await expect(page.getByText("Escape came through 0 times")).toBeVisible();

  // The next one is no longer the drawer's.
  await page.keyboard.press("Escape");
  await expect(page.getByText("Escape came through 1 times")).toBeVisible();
});

test("DFRM-0096 the drawer closes with its own button too, and the focus is back on the button that opened it", async ({
  page,
}) => {
  const { theme, cross, openDrawer } = await open(page);
  await openDrawer();
  await cross.click();
  await expect(theme).toBeFocused();
  await expect(cross).toBeHidden();

  await openDrawer();
  // Beside the drawer.
  await page.mouse.click(5, 5);
  await expect(theme).toBeFocused();
  await expect(cross).toBeHidden();
});

test("where the button that opened it is shut away, the button of the menu gets the focus", async ({
  page,
}) => {
  const { cross, openDrawer } = await open(page);
  await openDrawer();
  await page
    .getByTestId("opener-box")
    .evaluate((box) => box.setAttribute("inert", ""));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Navigation" })).toBeFocused();
  await expect(cross).toBeHidden();
});

test("the drawer marks the layout in use, a press switches it at once, and after a no it stays", async ({
  page,
}) => {
  const { html, cross, drawer, openDrawer } = await open(page);
  const stream = drawer.getByRole("button", { name: "Stream" });
  const classic = drawer.getByRole("button", { name: "Classic" });
  const no = page.getByRole("checkbox", { name: "Say no to a switch" });

  await openDrawer();
  await expect(stream).toHaveAttribute("aria-pressed", "true");
  await expect(classic).toHaveAttribute("aria-pressed", "false");

  async function expectClassic() {
    await expect(classic).toHaveAttribute("aria-pressed", "true");
    await expect(stream).toHaveAttribute("aria-pressed", "false");
    await expect(html).toHaveAttribute("data-layout", "classic");
  }
  await classic.click();
  await expectClassic();

  await page.keyboard.press("Escape");
  await expect(cross).toBeHidden();
  await no.check();
  await openDrawer();
  await stream.click();
  await expectClassic();

  // Without the no the same press switches.
  await page.keyboard.press("Escape");
  await expect(cross).toBeHidden();
  await no.uncheck();
  await openDrawer();
  await stream.click();
  await expect(stream).toHaveAttribute("aria-pressed", "true");
  await expect(html).toHaveAttribute("data-layout", "stream");
});

test("the pictures of the themes come with the first opening and stay", async ({
  page,
}) => {
  const { cross, pictures, openDrawer } = await open(page);
  await expect(pictures).toHaveCount(0);
  await openDrawer();
  await expect(pictures).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(cross).toBeHidden();
  await expect(pictures).toHaveCount(3);
});
