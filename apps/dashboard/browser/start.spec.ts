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

test("DFND-0014 the page draws its content and after it the one place for the messages, and nothing else around them", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  // What Next puts there draws nothing.
  const drawn = await page
    .locator("body > :not(script, [hidden], next-route-announcer)")
    .evaluateAll((elements) => elements.map((element) => element.outerHTML));
  expect(drawn).toEqual([
    "<h1>Home</h1>",
    '<div class="toast toast-top toast-end z-[9999]"></div>',
  ]);
});
