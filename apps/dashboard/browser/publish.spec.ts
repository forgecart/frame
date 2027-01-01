import { expect, test, type Page } from "@playwright/test";

/** Opens the two lines in this state of the sample data, and reads the rights of the person. */
async function linesIn(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
  await page.goto("/parts/publish/tried");
  await page.getByRole("button", { name: "Check" }).click();
  // The browser keeps the name of the shop once the check has read it.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("fc-store-name")))
    .not.toBeNull();
  return page.getByTestId("publish-state");
}

test("the state of a publish reaches each part of a page, and a person without the right to read it gets none", async ({
  browser,
  baseURL,
}) => {
  for (const [state, line] of [
    ["publish-building", "building locked https://blue-cups.shop.example"],
    ["publish-read-only", "idle free https://blue-cups.shop.example"],
    ["publish-not-allowed", "unknown locked"],
  ]) {
    // Each state in a browser of its own, which has kept no shop.
    const page = await browser.newPage({ baseURL });
    const lines = await linesIn(page, state, baseURL);
    await expect(lines, state).toHaveText([line, line]);
  }
});
