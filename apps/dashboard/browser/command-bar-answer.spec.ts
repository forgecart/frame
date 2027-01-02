import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const QUESTION = "Make the title larger";
/** Higher than the card can be in a low window. */
const LONG_QUESTION = [QUESTION, ...Array(7).fill("and larger")].join("\n");
const LOOKS = "I will look at your home page first.";
const LARGER = "The title of your home page is larger now.";

/** The air between the lines on the card and what stands on the edge of the bar, in px. */
const AIR = 4;

test.use({ viewport: { width: 1280, height: 720 } });

/** The window of a page that keeps whether the made-up assistant waits for its next step. */
interface SteppedWindow extends Window {
  isStepAwaited?: boolean;
}

test.beforeEach(async ({ page, baseURL }) => {
  await page
    .context()
    .addCookies([
      { name: "frame-sample", value: "chat-by-hand", url: baseURL ?? "" },
    ]);
  // A step that nobody waits for does nothing, so a test has to know whether one is waited for.
  await page.addInitScript(() => {
    const stepped: SteppedWindow = window;
    const listen = window.addEventListener;
    window.addEventListener = (...given: Parameters<typeof listen>) => {
      if (given[0] === "frame-sample-next") stepped.isStepAwaited = true;
      listen.apply(window, given);
    };
  });
  await open(page);
  await choose(page, "Classic");
  await expect(page.getByRole("feed")).toHaveCount(0);
  await atRest(page);
});

/** What a person meets who asks the assistant while the conversation is out of view. */
function partsOf(page: Page) {
  const bar = page.getByTestId("command-bar");
  const card = bar.getByTestId("command-bar-answer");
  const log = card.getByRole("log", { name: "Your question and its answer" });
  return {
    bar,
    card,
    log,
    /** The box that the lines scroll in. */
    lines: log.locator(".."),
    prose: card.getByTestId("stream-answer-prose"),
    fold: card.getByRole("button", { name: "Fold the answer away" }),
    box: bar.getByRole("textbox", { name: "Ask the assistant" }),
    confirmation: page.getByTestId("chat-confirmation"),
    /** The button behind the box; the tab can have the same name. */
    show: page.getByTestId("command-bar-answer-show"),
    opener: page.getByRole("button", { name: "Navigation" }),
    menu: page.getByTestId("phone-menu"),
    /** The opened pages and the lines of the conversation in the column. */
    articles: page.getByRole("article"),
  };
}

/** Opens the dashboard, once the browser has taken the page over and the column stands still. */
async function open(page: Page) {
  await page.goto("/dashboard");
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await atRest(page);
}

/** Chooses a layout in the person's menu. */
async function choose(page: Page, layout: "Classic" | "Stream") {
  await page.getByTestId("sidebar").getByTestId("profile-menu-trigger").click();
  await page
    .getByTestId("profile-menu")
    .getByRole("menuitemradio", { name: layout })
    .click();
}

/** Writes a message into the box and sends it. */
async function send(page: Page, message = QUESTION) {
  const { box } = partsOf(page);
  await box.fill(message);
  await box.press("Enter");
}

/** Lets the made-up assistant go on by so many steps, each once it waits for it. */
async function step(page: Page, times = 1) {
  for (let time = 1; time <= times; time += 1) {
    await page.waitForFunction(
      () => (window as SteppedWindow).isStepAwaited === true,
    );
    await page.evaluate(() => {
      (window as SteppedWindow).isStepAwaited = false;
      window.dispatchEvent(new Event("frame-sample-next"));
    });
  }
}

test("CPNL-0338 in Classic a question and its answer rise out of the bar with the first words", async ({
  page,
}) => {
  const { bar, card, log, prose, articles } = partsOf(page);
  await send(page);
  await expect(card).toHaveCount(0);

  const rising = bar.evaluate(async (plate) => {
    const tops: { glass: number; card: number }[] = [];
    while (tops.length < 25) {
      await new Promise((done) => requestAnimationFrame(done));
      const [glass, answer] = [
        ":scope > .fc-glass",
        "[data-testid='command-bar-answer']",
      ].map((part) => plate.querySelector(part)?.getBoundingClientRect().top);
      if (glass !== undefined && answer !== undefined)
        tops.push({ glass, card: answer });
    }
    return tops;
  });
  await step(page);
  const tops = await rising;
  for (const [frame, top] of tops.entries())
    expect(
      Math.abs(top.glass - top.card),
      `in frame ${frame + 1}`,
    ).toBeLessThanOrEqual(1);
  expect(tops[24]?.card).toBeLessThan((tops[0]?.card ?? 0) - 50);

  await expect(card).toHaveCount(1);
  await expect(log).toContainText(QUESTION);
  await expect(prose).toHaveText("I will look");
  await expect(log).toBeInViewport({ ratio: 1 });
  await expect(articles).toHaveCount(1);
  await expect(articles).toHaveAccessibleName("Home");
});

test("CPNL-0320 the card follows an answer that grows, and stays where a person reads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  const { card, lines, prose } = partsOf(page);
  const top = () => lines.evaluate(({ scrollTop }) => scrollTop);
  /** How far the last line ends below the box it scrolls in. */
  const hidden = () =>
    lines.evaluate((box) => {
      const last = box.querySelector("[role='log'] > :last-child");
      const end = last?.getBoundingClientRect().bottom ?? Infinity;
      return end - box.getBoundingClientRect().bottom;
    });
  /** How much higher the card is than it may be. */
  const over = () =>
    card.evaluate((element, air) => {
      const pieces = element.parentElement?.querySelector(
        ".fc-command-bar-pieces",
      );
      const standing = pieces?.getBoundingClientRect().height ?? 0;
      const { height } = element.getBoundingClientRect();
      return height - (0.45 * window.innerHeight + standing + air);
    }, AIR);

  async function expectToFollow(moment: string) {
    await expect.poll(hidden, moment).toBeLessThanOrEqual(0);
    expect(await over(), moment).toBeLessThanOrEqual(1);
  }

  await send(page, LONG_QUESTION);
  for (let count = 1; count <= 4; count += 1) {
    await step(page);
    await expect(prose).toHaveCount(1);
    await expectToFollow(`after step ${count}`);
  }
  // The dots that say more is on its way come a moment after the words, and the end with them.
  await expect(card.getByTestId("stream-bubble-writing")).toHaveCount(1);
  await expectToFollow("with the dots");
  await atRest(page);
  expect(
    await lines.evaluate((box) => box.scrollHeight - box.clientHeight),
  ).toBeGreaterThan(100);

  const read = (await top()) - 100;
  await lines.hover();
  await page.mouse.wheel(0, -100);
  await expect.poll(top).toBe(read);
  await step(page);
  await expect(card.getByTestId("stream-tool-run-toggle")).toHaveCount(1);
  await atRest(page);
  expect(await top()).toBe(read);
  expect(await hidden()).toBeGreaterThan(0);

  await page.mouse.wheel(0, 1000);
  await expect.poll(hidden).toBeLessThanOrEqual(0);
  for (let count = 6; count <= 13; count += 1) {
    await step(page);
    if (count >= 9) await expect(prose).toHaveCount(2);
    await expectToFollow(`after step ${count}`);
  }
  await expect(prose.last()).toContainText(LARGER.replace(" now.", ""));
});

test("an answer that was folded away stays away and can be had again", async ({
  page,
}) => {
  const { card, log, fold, show, confirmation } = partsOf(page);
  await send(page);
  await step(page, 2);
  await expect(card).toHaveCount(1);
  await fold.click();
  await expect(card).toHaveCount(0);
  for (let count = 3; count <= 13; count += 1) {
    await step(page);
    await atRest(page);
    await expect(card, `after step ${count}`).toHaveCount(0);
  }
  await expect(confirmation).toHaveText(LARGER);

  await show.click();
  await expect(show).toHaveCount(0);
  await expect(log).toContainText(QUESTION);
  await expect(log).toContainText(LOOKS);
  await expect(log).toContainText("Used 2 tools");
  await expect(log).toContainText(LARGER);
});

test("a card that came by itself goes with an answer that only says it is done, and one that was used stays", async ({
  page,
}) => {
  const { card, log, confirmation } = partsOf(page);
  await send(page);
  await step(page, 12);
  await expect(card).toHaveCount(1);
  await step(page);
  await expect(confirmation).toHaveText(LARGER);
  await expect(card).toHaveCount(0);

  await open(page);
  await send(page);
  await step(page, 4);
  await log.getByText(QUESTION).click();
  await step(page, 9);
  await expect(confirmation).toHaveText(LARGER);
  await atRest(page);
  await expect(card).toHaveCount(1);
  await expect(card).not.toHaveClass(/fc-command-bar-answer-out/);
  await expect(log).toContainText(LARGER);
});

test("SIDE-0013 Escape folds the card, and the menu of a phone takes its place", async ({
  page,
}) => {
  const { card, box, opener, menu } = partsOf(page);
  await send(page);
  await step(page, 2);
  await expect(card).toHaveCount(1);
  const heard = await page.evaluateHandle(() => {
    const keys: string[] = [];
    window.addEventListener("keydown", ({ key }) => keys.push(key));
    return keys;
  });
  await box.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(box).toBeFocused();
  expect(await heard.jsonValue()).toEqual([]);
  // With nothing to fold the key goes on, to a window over the page.
  await box.press("Escape");
  expect(await heard.jsonValue()).toEqual(["Escape"]);

  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await send(page);
  await step(page, 2);
  await expect(card).toHaveCount(1);
  await opener.click();
  await expect(menu).toBeVisible();
  await expect(card).toHaveCount(0);
  await opener.click();
  await expect(menu).toBeHidden();
  await atRest(page);
  await expect(card).toHaveCount(0);
});

test("in Stream the same lines stand between the pages", async ({ page }) => {
  const { card, articles } = partsOf(page);
  await send(page);
  await step(page, 4);
  await expect(card).toHaveCount(1);
  await choose(page, "Stream");
  await expect(card).toHaveCount(0);
  await expect(articles).toHaveCount(3);
  await expect(articles.nth(1)).toHaveAccessibleName("You said");
  await expect(articles.nth(1)).toContainText(QUESTION);
  await expect(articles.nth(2)).toHaveAccessibleName("The assistant answered");
  await expect(articles.nth(2)).toContainText(LOOKS);
});
