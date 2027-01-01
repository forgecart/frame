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

/** The same on a clock that stands still at a time of its own and that the test alone moves. */
async function stillLinesIn(page: Page, state: string, baseURL = "") {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  const lines = await linesIn(page, state, baseURL);
  await page.clock.pauseAt(now);
  return lines;
}

test("a press goes through its steps on a page, and both places show each of them", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL });
  const lines = await stillLinesIn(page, "publish-never", baseURL);
  const press = page.getByRole("button", { name: "Press" });
  await expect(lines).toHaveText(["idle free", "idle free"]);
  await press.click();
  await expect(lines).toHaveText(["preparing locked", "preparing locked"]);
  await expect(press).toBeDisabled();
  // Each step is looked at in its middle.
  await page.clock.runFor(500);
  for (const line of [
    "preparing locked",
    "waiting locked",
    "building locked",
    "starting locked",
    "idle free https://blue-cups.shop.example",
  ]) {
    await expect(lines).toHaveText([line, line]);
    await page.clock.runFor(1_000);
  }
  await expect(press).toBeEnabled();
  await expect(page.getByTestId("publish-refusal")).toHaveText("");

  const refused = await browser.newPage({ baseURL });
  const free = "idle free https://blue-cups.shop.example";
  const still = await stillLinesIn(refused, "publish-refused", baseURL);
  await expect(still).toHaveText([free, free]);
  await refused.getByRole("button", { name: "Press" }).click();
  await refused.clock.runFor(1_000);
  await expect(refused.getByTestId("publish-refusal")).toHaveText(
    "Nothing was saved yet.",
  );
  await expect(still).toHaveText([free, free]);
  await expect(refused.getByRole("button", { name: "Press" })).toBeEnabled();
});
