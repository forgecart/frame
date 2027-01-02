import type { Page } from "@playwright/test";

import { expect, test } from "./dashboard-test.ts";

const REFUSAL = "You do not have permission to perform this action.";

/** Opens the sample page that saves, for a person who may not, once its code runs. */
async function open(page: Page, baseURL = "") {
  await page
    .context()
    .addCookies([
      { name: "frame-sample", value: "without-rights", url: baseURL },
    ]);
  await page.goto("/dashboard/samples/save");
  await expect(page.locator("[data-stream-turn-address]")).toBeVisible();
  return {
    press: (name: string) =>
      page.getByRole("button", { name, exact: true }).click(),
    messages: page.locator(".toast .alert"),
  };
}

test("a save whose failure no page takes is told as one message", async ({
  page,
  baseURL,
}) => {
  const { press, messages } = await open(page, baseURL);
  await expect(messages).toHaveCount(0);
  await press("Save");
  await expect(messages).toHaveText([REFUSAL]);
});

test("a failure that a page takes is told by that page alone", async ({
  page,
  baseURL,
}) => {
  const { press, messages } = await open(page, baseURL);
  await press("Save and take it");
  await expect(page.getByText("The page took it")).toBeVisible();
  // The first failure would have told its own before this one.
  await press("Save");
  await expect(messages).toHaveText([REFUSAL]);
});
