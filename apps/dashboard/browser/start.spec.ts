import { expect, test } from "@playwright/test";

test("the address of a page draws the page that its file names", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveTitle("ForgeCart");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
});

test("an address below the dashboard that nobody knows leads to the dashboard", async ({
  page,
}) => {
  await page.goto("/dashboard/nobody/knows");
  await expect(page).toHaveURL("/dashboard");
});

test("DFND-0014 the page draws its content and after it the one place for the messages, and nothing else around them", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  // What Next puts there draws nothing.
  const drawn = await page
    .locator("body > :not(script, [hidden], next-route-announcer)")
    .evaluateAll((elements) =>
      elements.map((element) =>
        // The number of the opened page is another one each time.
        element.outerHTML.replace(
          /data-stream-turn="[^"]+"/,
          "data-stream-turn",
        ),
      ),
    );
  // In the comments React marks where a page begins and ends.
  expect(drawn).toEqual([
    '<div><article aria-label="Home" data-stream-turn data-stream-turn-address=""><!--$--><h1>Home</h1><!--/$--></article></div>',
    '<div class="toast toast-top toast-end z-[9999]"></div>',
  ]);
});
