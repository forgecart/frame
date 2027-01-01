import { expect, test, type Page } from "@playwright/test";

/** Opens the link in this state of the sample data, and reads the shop. */
async function openIn(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
  await page.goto("/parts/command-bar-website/tried");
  await page.getByRole("button", { name: "Check" }).click();
  // The browser keeps the name of the shop once it is read.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("fc-store-name")))
    .not.toBeNull();
  const link = page.getByTestId("command-bar-website");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener");
  return link;
}

test("DFRM-0072 the way to the site is grey and cannot be pressed without an address; with one it opens it in a new tab and names it; the published address counts before the preview", async ({
  browser,
  baseURL,
}) => {
  /** Each state in a browser of its own, which has kept no other shop. */
  const linkIn = async (state: string) =>
    openIn(await browser.newPage({ baseURL }), state, baseURL);

  const without = await linkIn("shop-without-name");
  await expect(without).not.toHaveAttribute("href");
  await expect(without).toHaveAttribute("aria-disabled", "true");
  await expect(without).toHaveClass(/(^| )btn-disabled( |$)/);
  await expect(without).toHaveCSS("pointer-events", "none");
  await expect(without).toHaveAttribute(
    "title",
    "See your website: it is not connected yet",
  );

  for (const [state, address, title] of [
    [
      "second-person",
      "https://preview.red-plates.shop.example",
      "See your website: nothing is published yet, so this opens the preview in a new tab",
    ],
    [
      "signed-in",
      "https://blue-cups.shop.example",
      "See your website: opens the published site in a new tab",
    ],
  ]) {
    const link = await linkIn(state);
    await expect(link, state).toHaveAttribute("href", address);
    await expect(link, state).toHaveAttribute("title", title);
    await expect(link, state).not.toHaveAttribute("aria-disabled");
    await expect(link, state).not.toHaveClass(/btn-disabled/);
  }
});

test("the way to the site stands at the end of the bar", async ({ page }) => {
  await page.goto("/parts/command-bar/rest");
  const cells = page
    .getByTestId("command-bar")
    .locator("> :not([aria-hidden])");
  await expect(cells).toHaveCount(3);
  const link = cells.last().getByTestId("command-bar-website");
  await expect(link).toBeVisible();
  await expect(link).toHaveAccessibleName("See your website");
});
