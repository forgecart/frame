import { expect, test } from "./dashboard-test.ts";

test("DFRM-0006 an unknown address below /dashboard leads to /dashboard", async ({
  page,
}) => {
  for (const address of [
    "/dashboard/nobody",
    "/dashboard/nobody/knows",
    "/dashboard/a%20b",
  ]) {
    await page.goto(address);
    await expect(page).toHaveURL("/dashboard");
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  }
});
