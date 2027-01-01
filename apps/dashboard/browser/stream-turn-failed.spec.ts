import { expect, test } from "@playwright/test";

test("a page that could not be opened says so and can be tried again", async ({
  page,
}) => {
  await page.goto("/parts/stream-turn-failed/rest");
  await page.waitForLoadState("networkidle");
  const message = page.getByTestId("stream-turn-failed").getByRole("alert");
  await expect(message.locator("p")).toHaveText([
    "This page couldn't be opened.",
    "ForgeCart couldn't load it. Check your connection, then try again.",
  ]);
  await expect(page.getByText("Tried again 0 times")).toBeVisible();
  await message.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Tried again 1 times")).toBeVisible();
});
