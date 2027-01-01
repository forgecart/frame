import { expect, test, type Page } from "@playwright/test";

/** Opens a state of the sheet, once its page can be used, with what a person meets there. */
async function open(page: Page, part: string, state: string) {
  await page.goto(`/parts/${part}/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    offline: page.getByTestId("command-bar-offline"),
    archived: page.getByTestId("chat-archived-line"),
    strip: page.getByTestId("chat-activity-strip"),
    status: page.getByRole("status"),
    retry: page.getByRole("button", { name: "Retry", exact: true }),
    newChat: page.getByRole("button", { name: "New chat", exact: true }),
    drawAgain: page.getByRole("button", { name: "Draw again", exact: true }),
    box: page.getByRole("textbox", { name: "Box" }),
    told: page.getByTestId("told"),
  };
}

/** Presses `Take away` and holds every movement of the page as soon as the lines go. */
async function takeAwayAndHold(page: Page) {
  await page.evaluate(async () => {
    const plate = document.querySelector(".fc-command-bar-pieces")!;
    const goes = new Promise<void>((told) => {
      new MutationObserver((_, observer) => {
        if (
          plate.querySelector(".fc-chat-piece-out, .fc-chat-pieces-out") ===
          null
        )
          return;
        observer.disconnect();
        told();
      }).observe(plate, { attributeFilter: ["class"], subtree: true });
    });
    [...document.querySelectorAll("button")]
      .find(({ textContent }) => textContent === "Take away")!
      .click();
    await goes;
    for (const movement of document.getAnimations()) movement.pause();
  });
}

test("CPNL-0225 only a lost connection can be tried again, and a conversation that was put aside leads to a new one", async ({
  page,
}) => {
  const tried = await open(page, "chat-offline-line", "tried");
  await expect(tried.status).toHaveCount(3);
  for (const line of [tried.offline, tried.archived, tried.strip])
    await expect(line).toHaveRole("status");
  await expect(tried.offline).toContainText(
    "No connection — trying again. The assistant goes on working.",
  );
  await expect(tried.archived).toContainText(
    "This conversation is archived — it can be read, not continued.",
  );

  await tried.box.focus();
  await tried.retry.click();
  await expect(tried.told).toHaveText("Retry: 1, New chat: 0");
  await expect(tried.box).toBeFocused();
  await tried.newChat.click();
  await expect(tried.told).toHaveText("Retry: 1, New chat: 1");
  await expect(tried.box).toBeFocused();

  const month = await open(page, "chat-offline-line", "month");
  await expect(month.offline).toContainText("February 1, 2027");
  await expect(month.retry).toHaveCount(0);
});

test("each line plays its last movement and is gone then", async ({ page }) => {
  const { offline, archived, strip, status, drawAgain } = await open(
    page,
    "chat-offline-line",
    "tried",
  );
  await drawAgain.click();
  await drawAgain.click();
  const block = page.locator("div.block", { has: strip }).last();
  for (const line of [offline, archived, strip])
    await expect(line).toBeVisible();
  for (const line of [offline, archived])
    await expect(line).not.toContainClass("fc-chat-piece-out");
  await expect(block).not.toContainClass("fc-chat-pieces-out");

  await takeAwayAndHold(page);
  for (const line of [offline, archived]) {
    await expect(line).toBeVisible();
    await expect(line).toContainClass("fc-chat-piece-out");
  }
  await expect(strip).toBeVisible();
  await expect(block).toContainClass("fc-chat-pieces-out");

  await page.evaluate(() => {
    for (const movement of document.getAnimations())
      // The ring of the strip turns without an end, and such a movement cannot be finished.
      if (movement.effect?.getComputedTiming().endTime !== Infinity)
        movement.finish();
  });
  await expect(status).toHaveCount(0);
});

test.describe("in a window of 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("on a telephone the whole reason can be read", async ({ page }) => {
    for (const [part, state, words] of [
      [
        "chat-activity-strip",
        "waiting",
        "Waiting — the assistant finishes another request of your store first.",
      ],
      [
        "chat-offline-line",
        "month",
        "The agent has used up its work for this month. It goes on on February 1, 2027. Your dashboard and your site are not affected. Write to us if you need it sooner.",
      ],
    ] as const) {
      const { status } = await open(page, part, state);
      const said = status.getByText(words, { exact: true });
      await expect(said).toBeVisible();
      const { scrollWidth, clientWidth } = await said.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

      const plate = await page.locator(".fc-command-bar-pieces").boundingBox();
      const footer = await page.locator("footer").boundingBox();
      expect(plate!.x).toBeGreaterThanOrEqual(footer!.x);
      expect(plate!.x + plate!.width).toBeLessThanOrEqual(
        footer!.x + footer!.width,
      );
    }
  });
});
