import { expect, test } from "./dashboard-test.ts";

test("the address of a page draws the page that its file names", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveTitle("Home · ForgeCart");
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
  const drawn = page.locator(
    "body > :not(script, [hidden], next-route-announcer)",
  );
  await expect(drawn).toHaveCount(2);
  // The box of the frame and of its question, and in it the one that keeps the frame from answering meanwhile.
  await expect(drawn.first()).toHaveClass("contents");
  await expect(drawn.first().locator("> *")).toHaveClass(["contents"]);
  await expect(drawn.first().locator("> * > *")).toHaveClass(["size-full"]);
  expect(await drawn.last().evaluate((element) => element.outerHTML)).toBe(
    '<div class="toast toast-top toast-end z-[9999]"></div>',
  );

  const inFrame = drawn.first().locator(".fc-app-surface > *");
  await expect(inFrame).toHaveClass([
    "relative flex min-h-0 flex-1",
    /(^| )fc-command-bar-row( |$)/,
    /(^| )drawer( |$)/,
  ]);
  const feed = inFrame.first().locator("#layout-content").getByRole("feed");
  await expect(feed).toHaveCount(1);
  const opened = feed.getByRole("article");
  await expect(opened).toHaveCount(1);
  await expect(opened).toHaveAccessibleName("Home");
  await expect(opened).toHaveAttribute("data-stream-turn-state", "live");
});
