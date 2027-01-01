import { expect, test } from "@playwright/test";

test("a layout named in the address is kept, and the address is clean", async ({
  page,
}) => {
  const html = page.locator("html");
  await page.goto("/dashboard?layout=classic");
  await expect(html).toHaveAttribute("data-layout", "classic");
  await expect(page).toHaveURL("/dashboard");
  // Without what Next keeps in the entry a step back to it would do nothing.
  expect(await page.evaluate(() => history.state)).toMatchObject({
    __NA: true,
  });

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(html).toHaveAttribute("data-layout", "classic");
  await expect(page).toHaveURL("/dashboard");
});
