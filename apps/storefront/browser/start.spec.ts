import { expect, test } from "@playwright/test";

test("the first page of the storefront says the name of the shop", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("ForgeCart");
  await expect(page.getByRole("heading", { name: "ForgeCart" })).toBeVisible();
});
