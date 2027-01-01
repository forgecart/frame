import { expect, test, type Page } from "@playwright/test";

import { holdMovements } from "./hold-movements.ts";

/** Opens the line over the bar, once its page can be used, with what a person meets there. */
async function open(page: Page) {
  await page.goto("/parts/leaving/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const line = page.locator(".fc-chat-piece");
  await expect(line).toContainText("No connection");
  return {
    line,
    retry: line.locator("button"),
    show: page.getByRole("button", { name: "Show", exact: true }),
    takeAway: page.getByRole("button", { name: "Take away", exact: true }),
    presses: page.getByText("Retry was pressed"),
  };
}

/**
 * Takes the line away and holds every movement of the page as soon as it goes: that of the box around the
 * line too, which would take the line from under the pointer.
 */
function takeAwayAndHold(page: Page) {
  return holdMovements(page, ".fc-chat-piece-out", () =>
    page.getByRole("button", { name: "Take away", exact: true }).click(),
  );
}

/** Lets every movement of the page end, and waits until the page has heard of it. */
async function endMovements(page: Page) {
  await page.evaluate(async () => {
    const movements = document.getAnimations();
    for (const movement of movements) movement.finish();
    await Promise.allSettled(movements.map(({ finished }) => finished));
    await new Promise((drawn) => requestAnimationFrame(drawn));
  });
}

test("CPNL-0210 a line over the bar stays until its last movement has ended, and is gone then", async ({
  page,
}) => {
  const { line } = await open(page);
  await expect(line).not.toContainClass("fc-chat-piece-out");

  await takeAwayAndHold(page);
  await expect(line).toBeVisible();
  await expect(line).toContainText("No connection");
  await expect(line).toContainClass("fc-chat-piece-out");

  await endMovements(page);
  await expect(line).toHaveCount(0);
});

test("a part that goes takes no press and no key", async ({ page }) => {
  const { line, retry, takeAway, presses } = await open(page);
  await expect(line).not.toHaveAttribute("inert");
  await retry.click();
  await expect(presses).toHaveText("Retry was pressed: 1");
  await takeAway.focus();
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  const stood = await retry.boundingBox();

  await takeAwayAndHold(page);
  await expect(line).toHaveAttribute("inert");
  const box = await retry.boundingBox();
  // It is still in its place, so the press misses it only because it goes.
  expect(box).toEqual(stood);
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await takeAway.focus();
  await page.keyboard.press("Tab");
  await expect(takeAway).not.toBeFocused();
  await expect(retry).not.toBeFocused();
  await expect(line).toBeVisible();
  await expect(presses).toHaveText("Retry was pressed: 1");
});

test("a part that comes back while it goes stays", async ({ page }) => {
  const { line, retry, show, presses } = await open(page);
  await takeAwayAndHold(page);
  await expect(line).toHaveAttribute("inert");

  await show.click();
  await expect(line).not.toHaveAttribute("inert");
  await expect(line).not.toContainClass("fc-chat-piece-out");

  await endMovements(page);
  await expect(line).toBeVisible();
  await retry.click();
  await expect(presses).toHaveText("Retry was pressed: 1");

  // It can go again, as at the first time.
  await takeAwayAndHold(page);
  await expect(line).toHaveAttribute("inert");
  await endMovements(page);
  await expect(line).toHaveCount(0);
});

test("a part that is taken away in the last moment of its first movement goes as well", async ({
  page,
}) => {
  const { line } = await open(page);
  await holdMovements(page, ".fc-chat-piece-out", () =>
    page.evaluate(() => {
      const piece = document.querySelector<HTMLElement>(".fc-chat-piece")!;
      // Hidden and shown again it comes anew.
      piece.style.display = "none";
      piece.getBoundingClientRect();
      piece.style.display = "";
      const [comes] = piece.getAnimations();
      const end = Number(comes.effect!.getComputedTiming().endTime);
      // One millisecond is left, and the next drawing is later than that.
      comes.startTime = Number(document.timeline.currentTime) - end + 1;
      [...document.querySelectorAll("button")]
        .find(({ textContent }) => textContent === "Take away")!
        .click();
    }),
  );
  await expect(line).toBeVisible();
  await expect(line).toContainClass("fc-chat-piece-out");

  await endMovements(page);
  await expect(line).toHaveCount(0);
});

test.describe("with less movement", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("where less movement is asked for a part goes at once", async ({
    page,
  }) => {
    const { line } = await open(page);
    const seen = await page.evaluate(async () => {
      const piece = document.querySelector(".fc-chat-piece")!;
      const begun: string[] = [];
      for (const kind of ["animationstart", "transitionrun"])
        piece.addEventListener(kind, () => begun.push(kind));
      [...document.querySelectorAll("button")]
        .find(({ textContent }) => textContent === "Take away")!
        .click();
      // A movement says that it runs with the next frame.
      for (let frame = 0; frame < 2; frame += 1)
        await new Promise((drawn) => requestAnimationFrame(drawn));
      return { begun, isThere: piece.isConnected };
    });
    expect(seen).toEqual({ begun: [], isThere: false });
    await expect(line).toHaveCount(0);
  });
});
