import { expect, test, type Page } from "@playwright/test";

const READING = "Reading the Home page…";
const CHANGING = "Changing the Home page…";
const CHECKING = "Putting it on your site…";
const LARGER = "The title of your home page is larger now.";

/** Opens the bar with the buttons that give the tab its lines, once its page can be used. */
async function open(page: Page) {
  await page.goto("/parts/command-bar-errand/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const tab = page.getByTestId("command-bar-errand");
  return {
    tab,
    /** The button that the tab is. */
    press: tab.getByRole("button"),
    lines: tab.locator('[class*="fc-errand-lines"] > *'),
    box: page.getByRole("textbox", { name: "Ask the assistant" }),
    confirmation: page.getByTestId("chat-confirmation"),
    presses: page.getByText("The tab was pressed"),
    give: (name: string) =>
      page.getByRole("button", { name, exact: true }).click(),
  };
}

/**
 * Presses the button `name` and holds every movement of the page as soon as an element in the bar
 * has the class `goes`.
 */
async function giveAndHold(page: Page, name: string, goes: string) {
  await page.evaluate(
    async ([label, mark]) => {
      const held = new Promise<void>((told) => {
        new MutationObserver((_, observer) => {
          if (document.querySelector(`footer [class*="${mark}"]`) === null)
            return;
          observer.disconnect();
          for (const movement of document.getAnimations()) movement.pause();
          told();
        }).observe(document.querySelector("footer")!, {
          subtree: true,
          childList: true,
          attributeFilter: ["class"],
        });
      });
      [...document.querySelectorAll("button")]
        .find(({ textContent }) => textContent === label)!
        .click();
      await held;
    },
    [name, goes],
  );
}

/** Lets every movement of the page that has an end come to it. */
async function endMovements(page: Page) {
  await page.evaluate(() => {
    for (const movement of document.getAnimations())
      if (movement.effect?.getComputedTiming().endTime !== Infinity)
        movement.finish();
  });
}

test("CPNL-0318 the tab says what a press shows, tells the press once and leaves the caret in the box", async ({
  page,
}) => {
  const { tab, press, box, presses, give } = await open(page);
  await expect(tab).toHaveCount(0);
  await give("Read");
  await expect(tab).toHaveAttribute("data-mark", "working");
  await expect(press).toHaveAccessibleName("Show what is being done");
  await expect(press).toHaveAttribute("aria-expanded", "false");
  await expect(press).not.toHaveAttribute("title");

  await box.focus();
  await press.click();
  await expect(presses).toHaveText("The tab was pressed: 1");
  await expect(box).toBeFocused();

  await press.focus();
  await page.keyboard.press("Enter");
  await expect(presses).toHaveText("The tab was pressed: 2");

  await give("Done");
  await expect(tab).toHaveAttribute("data-mark", "done");
  await expect(press).toHaveAccessibleName("Show the answer");
  await expect(press).toHaveAttribute("aria-expanded", "false");
  await expect(press).toHaveAttribute("title", "Done");

  await give("Stopped");
  await expect(tab).toHaveAttribute("data-mark", "stopped");
  await expect(press).toHaveAccessibleName("Show the answer");
  await expect(press).not.toHaveAttribute("title");
  // A press that was told twice would have been counted by now.
  await expect(presses).toHaveText("The tab was pressed: 2");
});

test("CPNL-0319 a new line rolls in, one is left afterwards, and the tab has its width", async ({
  page,
}) => {
  const { lines, give } = await open(page);
  await give("Read");
  await expect(lines).toHaveText([READING]);
  await expect(lines).not.toHaveClass(/fc-errand-line-comes/);

  await giveAndHold(page, "Change", "fc-errand-line-goes");
  await expect(lines).toHaveText([READING, CHANGING]);
  await expect(lines.nth(0)).toHaveClass(/fc-errand-line-goes/);
  await expect(lines.nth(1)).toHaveClass(/fc-errand-line-comes/);
  await expect(lines.nth(1)).not.toHaveClass(/fc-errand-line-goes/);

  await endMovements(page);
  await expect(lines).toHaveText([CHANGING]);
  const { words, around } = await lines.evaluate((line) => ({
    words: line.getBoundingClientRect().width,
    around: line.parentElement!.getBoundingClientRect().width,
  }));
  expect(words).toBeGreaterThan(50);
  expect(Math.abs(around - words)).toBeLessThanOrEqual(1);
});

test("CPNL-0309 a line can be read, of those that came meanwhile only the newest follows, and the end does not wait", async ({
  page,
}) => {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  const { tab, lines, give } = await open(page);
  await page.clock.pauseAt(now);

  await give("Read");
  await expect(lines).toHaveText([READING]);
  // Every text that the tab ever has from here on.
  await tab.evaluate((element) => {
    const seen: string[] = [];
    new MutationObserver(() => seen.push(element.textContent)).observe(
      element,
      { subtree: true, childList: true, characterData: true },
    );
    Object.assign(window, { seen });
  });
  await page.clock.runFor(100);
  await give("Change");
  await give("Check");
  await page.clock.runFor(799);
  await expect(lines).toHaveText([READING]);

  await page.clock.runFor(1);
  await expect(lines.last()).toHaveText(CHECKING);
  await expect(lines).toHaveText([CHECKING]);

  await page.clock.runFor(100);
  await give("Done");
  await expect(lines.last()).toHaveText("Done");
  const seen = await page.evaluate(
    () => (window as unknown as { seen: string[] }).seen,
  );
  expect(seen.join()).toContain(CHECKING);
  expect(seen.join()).not.toContain(CHANGING);
});

test("the tab goes back behind the bar, and at once where less movement is asked for", async ({
  page,
  browser,
  baseURL,
}) => {
  const { tab, give } = await open(page);
  await give("Read");
  await expect(tab).toBeVisible();
  await expect(tab).not.toContainClass("fc-chat-piece-out");
  await giveAndHold(page, "Nothing", "fc-chat-piece-out");
  await expect(tab).toContainClass("fc-chat-piece-out");
  await expect(tab).toContainText(READING);
  await endMovements(page);
  await expect(tab).toHaveCount(0);

  const still = await browser.newPage({ baseURL, reducedMotion: "reduce" });
  const calm = await open(still);
  await calm.give("Read");
  await expect(calm.lines).toHaveText([READING]);
  /** Presses a button and gives the lines of the tab in the first drawing in which they are others. */
  const drawnAfter = (name: string) =>
    still.evaluate(async (label) => {
      const linesNow = () =>
        [
          ...document.querySelectorAll(
            '[data-testid="command-bar-errand"] [class*="fc-errand-lines"] > *',
          ),
        ].map(({ textContent }) => textContent);
      const before = linesNow().join();
      [...document.querySelectorAll("button")]
        .find(({ textContent }) => textContent === label)!
        .click();
      do await new Promise((drawn) => requestAnimationFrame(drawn));
      while (linesNow().join() === before);
      return linesNow();
    }, name);
  expect(await drawnAfter("Change")).toEqual([CHANGING]);
  expect(await drawnAfter("Nothing")).toEqual([]);
  await expect(calm.tab).toHaveCount(0);
  await still.close();
});

test("CPNL-0207 what was done stands in the empty box and is gone with the first letter", async ({
  page,
}) => {
  const { box, confirmation, give } = await open(page);
  await expect(confirmation).toHaveCount(0);
  await give("Confirm");
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toHaveText(LARGER);
  await expect(confirmation).toHaveAttribute("aria-hidden", "true");
  await expect(box).toHaveAttribute("placeholder", LARGER);
  /** The colour of the same words in the box itself, which are not to be seen under it. */
  const ink = () =>
    box.evaluate((element) => getComputedStyle(element, "::placeholder").color);
  expect(await ink()).toBe("rgba(0, 0, 0, 0)");

  await box.click();
  // A blank is a sign like a letter.
  for (const sign of ["a", " "]) {
    await page.keyboard.type(sign);
    await expect(box).toHaveValue(sign);
    await expect(confirmation).toHaveCount(0);
    await page.keyboard.press("Backspace");
    await expect(box).toHaveValue("");
    await expect(confirmation).toHaveText(LARGER);
  }
});
