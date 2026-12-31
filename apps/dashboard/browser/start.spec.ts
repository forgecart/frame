import { expect, test } from "@playwright/test";

test("the address of a page draws the page that its file names", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveTitle("ForgeCart");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
});

test("the first address leads to the page to sign in, one that nobody knows to the dashboard", async ({
  page,
  request,
}) => {
  const first = await request.get("/", { maxRedirects: 0 });
  expect(first.headers()["location"]).toBe("/login");

  for (const address of ["/nobody/knows", "/dashboard/nobody/knows"]) {
    await page.goto(address);
    await expect(page).toHaveURL("/dashboard");
  }
});
