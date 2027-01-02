import { expect, test, type Locator, type Page } from "@playwright/test";

/** The page General as it stands in `page`. */
function general(page: Page) {
  return {
    box: page.getByRole("textbox"),
    save: page.getByTestId("settings-general-save"),
    discard: page.getByRole("button", { name: "Discard" }),
    /** What the rest of the dashboard calls the shop. */
    openShop: page.getByTestId("open-shop"),
    saved: page.locator(".alert", { hasText: "Settings saved successfully" }),
    refusal: page
      .getByRole("alert")
      .filter({ hasText: "Couldn't save your settings" }),
    card: page.locator("section.card"),
  };
}

/** Opens a state of the sheet, once its code runs. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/settings-general/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return general(page);
}

/** Stops the clock of the page: from then on an answer comes when the test lets it. */
async function stopClock(page: Page) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
}

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return { top: box.y, foot: box.y + box.height };
}

/** A save in this state is refused with `words`, above the card, and what was typed stays. */
async function expectRefused(page: Page, state: string, words: string) {
  const shown = await open(page, state);
  const { box, save, saved, refusal, card } = shown;
  await expect(box).toHaveValue("Blue Cups");
  await box.fill("Blue Bowls");
  await save.click();

  await expect(refusal).toBeVisible();
  await expect(refusal.locator("p")).toHaveText([
    "Couldn't save your settings",
    words,
  ]);
  await expect(refusal.getByRole("button")).toHaveCount(0);
  const notice = await boxOf(refusal);
  expect(notice.foot).toBeLessThanOrEqual((await boxOf(card)).top);
  await expect(box).toHaveValue("Blue Bowls");
  await expect(save).toHaveText("Save");
  await expect(save).toBeEnabled();
  await expect(saved).toHaveCount(0);
  return shown;
}

test("SETT-0043 General shows one card with one field that holds the name of the shop, and Enter in it loads nothing", async ({
  page,
}) => {
  const { box, save, discard, saved, card } = await open(page, "rest");
  await expect(page.getByRole("heading")).toHaveText([
    "General",
    "Shop information",
  ]);
  await expect(card).toHaveCount(1);
  await expect(box).toHaveCount(1);
  await expect(box).toHaveValue("Blue Cups");
  await expect(save).toBeDisabled();
  await expect(discard).toHaveCount(0);

  const heading = await boxOf(
    card.getByRole("heading", { name: "Shop information" }),
  );
  const group = await boxOf(page.getByRole("group", { name: "Shop name" }));
  expect(Math.abs(group.top - heading.foot - 16)).toBeLessThanOrEqual(1);

  const address = page.url();
  const loads: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads.push(request.url());
  });
  await box.press("Enter");
  // A browser sends a form at once, and the first answer after that is this one.
  await page.waitForLoadState("networkidle");
  expect(loads).toEqual([]);
  expect(page.url()).toBe(address);
  await expect(box).toHaveValue("Blue Cups");
  await expect(saved).toHaveCount(0);
});

test("SETT-0044 a changed name is saved once, without the blanks at its ends, and the open shop has it at once", async ({
  page,
}) => {
  await stopClock(page);
  const { box, save, discard, openShop, saved } = await open(page, "tried");
  await expect(openShop).toHaveText("Blue Cups");
  await box.fill("  Blue Bowls  ");
  await expect(discard).toBeVisible();

  await save.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(save).toHaveText("Saving…");
  await expect(save).toHaveAttribute("aria-busy", "true");
  await expect(box).toBeDisabled();
  await expect(discard).toBeDisabled();
  await expect(saved).toHaveCount(0);

  await page.clock.runFor(1);
  await expect(saved).toHaveCount(1);
  await expect(box).toHaveValue("Blue Bowls");
  await expect(box).toBeEnabled();
  await expect(save).toHaveText("Save");
  await expect(save).toBeDisabled();
  await expect(discard).toHaveCount(0);
  await expect(openShop).toHaveText("Blue Bowls");
  // The answer to a second save would have come by now.
  await page.clock.runFor(100);
  await expect(saved).toHaveCount(1);
});

test("an emptied name is left out of the save, and the saved one is back", async ({
  page,
}) => {
  await stopClock(page);
  const { box, save, discard, openShop, saved } = await open(page, "tried");
  await box.fill("");
  await expect(discard).toBeVisible();
  // Also here the second press is not heard.
  await save.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  // The clock stands, so nothing was sent that could be answered.
  await expect(saved).toHaveCount(1);
  await expect(box).toHaveValue("Blue Cups");
  await expect(openShop).toHaveText("Blue Cups");
  await expect(save).toBeDisabled();
});

test("SETT-0046 an engine that does not answer loses nothing that was typed", async ({
  page,
}) => {
  const { box, save, discard, refusal } = await expectRefused(
    page,
    "silent",
    "Check your connection, then try again.",
  );
  await discard.click();
  await expect(box).toHaveValue("Blue Cups");
  await expect(refusal).toHaveCount(0);
  await expect(save).toBeDisabled();
});

test("SETT-0048 a person who may not rename the shop sees its name, and a save is answered with the refusal", async ({
  page,
}) => {
  await expectRefused(
    page,
    "without-rights",
    "You do not have permission to perform this action.",
  );
});

test("SETT-0047 a name that could not be loaded gives today's card with a second try and no Save", async ({
  page,
}) => {
  const { box, save, card } = await open(page, "not-read");
  const failed = page.getByTestId("error-card");
  await expect(failed).toContainText("Couldn't load your settings");
  await expect(failed.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(save).toHaveCount(0);

  await open(page, "first-read");
  await expect(box).toHaveValue("Blue Cups");
  await expect(save).toBeDisabled();
});

test("a name typed before the code of the page has come can be saved", async ({
  page,
}) => {
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    await held;
    await route.continue();
  });
  const { box, save, openShop } = general(page);
  await page.goto("/parts/settings-general/tried", { waitUntil: "commit" });
  await box.fill("Blue Bowls");
  await expect(save).toBeDisabled();

  letGo();
  await expect(save).toBeEnabled();
  await expect(box).toHaveValue("Blue Bowls");
  await save.click();
  await expect(openShop).toHaveText("Blue Bowls");
  await expect(box).toHaveValue("Blue Bowls");
});

test("a page that the server drew with the name does not read the shop a second time", async ({
  page,
}) => {
  // A reading would fail here, and its card would stand in the place of the name.
  await stopClock(page);
  const { box } = await open(page, "silent");
  await page.clock.runFor(1000);
  await expect(box).toHaveValue("Blue Cups");
  await expect(page.getByTestId("error-card")).toHaveCount(0);
});
