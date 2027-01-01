import { expect, test, type Locator, type Page } from "@playwright/test";

/** Longer than a frame: what came by then is drawn. */
const FRAME_MS = 20;

/** Opens the line that can be tried, once its page can be used, with what a person meets on it. */
async function open(page: Page) {
  await page.goto("/parts/stream-chat-line/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    press: (name: string) =>
      page.getByRole("button", { name, exact: true }).click(),
    prose: page.getByTestId("stream-answer-prose"),
    dots: page.getByTestId("stream-bubble-writing"),
    tools: page.getByTestId("stream-tool-run"),
    busy: page.locator("[aria-busy]"),
  };
}

/** The same on a clock that the test alone moves. */
async function openStill(page: Page) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
  return open(page);
}

test("CPNL-0161 a growing text stands once, hidden from a screen reader, and its whole takes its place in the same element", async ({
  page,
}) => {
  const { press, prose, dots, busy } = await open(page);
  await expect(dots).toBeVisible();
  await expect(prose).toHaveCount(0);
  await expect(busy).toHaveAttribute("aria-busy", "true");

  await press("Write");
  await expect(prose).toHaveCount(1);
  await expect(prose).toHaveText("It is bl");
  await expect(prose.locator("strong")).toHaveText("bl");
  await expect(prose).toHaveAttribute("aria-hidden", "true");
  await expect(dots).toHaveCount(0);
  await prose.evaluate((element) => element.setAttribute("data-mark", "first"));

  await press("Whole");
  await expect(prose).toHaveCount(1);
  await expect(prose).toHaveText("It is blue now.");
  await expect(prose).toHaveAttribute("data-mark", "first");
  await expect(prose).not.toHaveAttribute("aria-hidden");
});

test("the dots come back when nothing came for a moment after a text, and not behind a row of tools", async ({
  page,
}) => {
  const { press, prose, dots, tools } = await openStill(page);
  await expect(dots).toBeVisible();
  await press("Write");
  await page.clock.runFor(FRAME_MS);
  await expect(prose).toHaveText("It is bl");
  // However long the next words take, the text that grows says that more comes.
  await page.clock.runFor(1_000);
  await expect(dots).toHaveCount(0);

  await press("Whole");
  await expect(prose).toHaveText("It is blue now.");
  await page.clock.runFor(599);
  await expect(dots).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(dots).toBeVisible();

  await press("Use a tool");
  await expect(dots).toHaveCount(0);
  await expect(tools).toHaveAttribute("data-state", "live");
  await expect(tools.getByTestId("stream-tool-run-label")).toHaveClass(
    /skeleton-text/,
  );
  await page.clock.runFor(1_000);
  await expect(dots).toHaveCount(0);

  // A row with a text behind it is over, though the answer goes on.
  await press("Write");
  await page.clock.runFor(FRAME_MS);
  await expect(prose).toHaveCount(2);
  await expect(tools).toHaveAttribute("data-state", "settled");
});

test("nothing grows in an answer that is over", async ({ page }) => {
  const { press, prose, dots, tools, busy } = await open(page);
  await press("Write");
  await press("Whole");
  await press("Use a tool");
  await press("Write");
  await expect(prose).toHaveText(["It is blue now.", "It is bl"]);
  await expect(busy).toHaveCount(1);

  await press("End");
  await expect(prose).toHaveText(["It is blue now."]);
  await expect(prose).not.toHaveAttribute("aria-hidden");
  await expect(busy).toHaveCount(0);
  await expect(dots).toHaveCount(0);
  await expect(tools).toHaveAttribute("data-state", "settled");
});

test("CPNL-0162 a message stands as it was written, and its age goes on", async ({
  page,
}) => {
  const { press } = await open(page);
  const message = page.locator("p", { hasText: "Make " });
  // `toHaveText` would let another number of blanks pass, and a break for a blank.
  expect(await message.textContent()).toBe(
    "Make **this** <b>larger</b>\nand the button blue, please.",
  );
  // A line is 24 px high.
  expect((await message.boundingBox())?.height).toBe(2 * 24);
  await expect(message.locator("b, strong")).toHaveCount(0);

  await expect(page.getByText(/^You · /)).toHaveText("You · just now");
  await press("One minute later");
  await expect(page.getByText(/^You · /)).toHaveText("You · 1m ago");
});

/** How high a dot stands and how strong it is, `ms` after its wave was given to it. */
const dotAt = (dot: Locator, ms: number) =>
  dot.evaluate((element, time) => {
    const [wave] = element.getAnimations();
    wave.pause();
    wave.currentTime = time;
    return {
      top: element.getBoundingClientRect().top,
      opacity: Number(getComputedStyle(element).opacity),
    };
  }, ms);

test("the three dots go up and down one after the other", async ({ page }) => {
  const { dots } = await open(page);
  const each = dots.locator("span > span");
  await expect(each).toHaveCount(3);
  const waves = () =>
    each.evaluateAll((elements) =>
      elements.map((element) => {
        const [timing] = element
          .getAnimations()
          .map(({ effect }) => effect?.getTiming());
        return [timing?.duration, timing?.iterations, timing?.delay];
      }),
    );
  const expected = [0, 150, 300].map((delay) => [1_200, Infinity, delay]);
  expect(await waves()).toEqual(expected);

  const first = await dotAt(each.first(), 0);
  expect(first.opacity).toBeCloseTo(0.35);
  const top = await dotAt(each.first(), 450);
  expect(first.top - top.top).toBeCloseTo(6);
  expect(top.opacity).toBe(1);
  expect(await dotAt(each.first(), 900)).toEqual(first);
  expect(await dotAt(each.first(), 1_199)).toEqual(first);
  // The last one rests until its own beginning.
  expect(await dotAt(each.last(), 299)).toEqual(first);

  // For a person who asks for less movement the sign before them stands still, and they do not.
  const sign = dots.getByText("▌");
  await expect(sign).toHaveCSS("animation-duration", "1s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(sign).toHaveCSS("animation-name", "none");
  expect(await waves()).toEqual(expected);
});
