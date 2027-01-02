import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const QUESTION = "Make the title larger";
const SECOND = "And the button";
const LARGER = "The title of your home page is larger now.";

/** Where the browser keeps which conversation is open. */
const KEY = "__FORGECART_GLOBAL_CHAT_SESSION__";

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
});

/** The menu before the words, its question, and what tells how the conversation stands. */
function partsOf(page: Page) {
  const bar = page.getByTestId("command-bar");
  const menu = bar.getByTestId("command-bar-more-menu");
  return {
    bar,
    plus: bar.getByRole("button", { name: "Attach and more" }),
    menu,
    rows: menu.getByRole("listitem"),
    newChat: menu.getByRole("button", { name: "New chat" }),
    remove: menu.getByRole("button", { name: "Delete conversation" }),
    question: page.getByRole("alertdialog", {
      name: "Delete this conversation?",
    }),
    box: bar.getByRole("textbox", { name: "Ask the assistant" }),
    confirmation: page.getByTestId("chat-confirmation"),
    tab: page.getByTestId("command-bar-errand"),
    waiting: bar.getByTestId("chat-queue-item"),
    answer: page.getByRole("article", { name: "The assistant answered" }),
  };
}

/** Opens an address of the dashboard, once the browser has taken the page over and the column stands still. */
async function open(page: Page, address = "/dashboard") {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await atRest(page);
  return partsOf(page);
}

/** Writes a message into the box and sends it. */
async function send(page: Page, message: string) {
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

/** The id of the conversation that the browser keeps for the next page. */
function keptId(page: Page): Promise<string | null> {
  return page.evaluate((key) => localStorage.getItem(key), KEY);
}

test("the plus opens a menu with a new conversation and the deleting, and Escape leads back to the box", async ({
  page,
}) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 720 });
    const { bar, plus, menu, rows, box } = await open(page);
    const moment = `in a window of ${width} px`;
    await expect(menu, moment).toBeHidden();
    await plus.click();
    await expect(menu, moment).toBeVisible();
    await expect(rows, moment).toHaveText(["New chat", "Delete conversation"]);
    await expect(menu, moment).toBeInViewport({ ratio: 1 });

    // It grows out of the plus: its place is asked for until it has come to rest.
    await expect(async () => {
      const over = await menu.boundingBox();
      const plate = await bar.boundingBox();
      if (over === null || plate === null) throw new Error("Not drawn.");
      expect(over.y + over.height).toBeLessThanOrEqual(plate.y + 1);
      if (width !== 390) return;
      const edge = await bar.evaluate((element) => element.clientLeft);
      expect(over.x).toBeCloseTo(plate.x + edge, 0);
      expect(over.width).toBeCloseTo(plate.width - 2 * edge, 0);
    }, moment).toPass({ timeout: 5_000 });

    await page.keyboard.press("Escape");
    await expect(menu, moment).toBeHidden();
    await expect(box, moment).toBeFocused();
  }
});

test("a new conversation begins with the next message and not while the assistant works", async ({
  page,
}) => {
  const {
    bar,
    plus,
    menu,
    rows,
    newChat,
    remove,
    box,
    confirmation,
    tab,
    waiting,
  } = await open(page);
  await plus.click();
  await expect(newChat).toBeEnabled();
  await expect(remove).toBeDisabled();
  await page.keyboard.press("Escape");

  await send(page, QUESTION);
  await step(page, 3);
  await plus.click();
  await expect(newChat).toBeDisabled();
  await expect(remove).toBeEnabled();
  await expect(rows.first()).not.toHaveAttribute("title");
  await page.keyboard.press("Escape");

  await send(page, SECOND);
  await expect(waiting).toHaveText([SECOND]);
  await plus.click();
  await expect(newChat).toBeDisabled();
  await expect(rows.first()).toHaveAttribute(
    "title",
    "Send or remove the queued messages first",
  );
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Remove queued message" }).click();
  await expect(waiting).toHaveCount(0);

  await step(page, 10);
  await expect(confirmation).toHaveText(LARGER);
  await expect(tab).toHaveCount(0);
  const first = await keptId(page);
  expect(first).not.toBeNull();

  await plus.click();
  await newChat.click();
  await expect(menu).toBeHidden();
  await expect(box).toBeFocused();
  await expect(confirmation).toHaveCount(0);
  expect(await keptId(page)).toBeNull();

  await send(page, SECOND);
  await step(page, 13);
  await expect(confirmation).toHaveText(LARGER);
  const next = await keptId(page);
  expect(next).not.toBeNull();
  expect(next).not.toBe(first);
});

test("CPNL-0341 a conversation is deleted after a yes, also while the assistant works", async ({
  page,
}) => {
  const { plus, menu, remove, question, box, confirmation, tab, answer } =
    await open(page);
  await send(page, QUESTION);
  await step(page, 3);
  const first = await keptId(page);
  expect(first).not.toBeNull();

  await plus.click();
  await remove.click();
  await expect(menu).toBeHidden();
  await expect(question).toBeVisible();
  await expect(question).toContainText(
    "The reply in progress is stopped and the whole conversation, including its transcript, is permanently deleted. A fresh conversation opens afterwards.",
  );
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  // The menu beside the pages lies over the bar, and the question over both.
  const isCovered = await page.getByTestId("sidebar").evaluate((beside) => {
    const { x, y, width, height } = beside.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return width > 0 && top?.closest("dialog") !== null;
  });
  expect(isCovered).toBe(true);

  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(box).toBeFocused();
  await expect(tab).toHaveCount(1);
  expect(await keptId(page)).toBe(first);
  await step(page, 2);
  await expect(tab).toContainText("Reading the Home page…");

  await plus.click();
  await remove.click();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(question).toHaveCount(0);
  await expect(box).toBeFocused();
  await expect(tab).toHaveCount(0);
  expect(await keptId(page)).toBeNull();

  const before = await answer.innerText();
  for (let time = 1; time <= 5; time += 1)
    await page.evaluate(async () => {
      (window as SteppedWindow).isStepAwaited = false;
      window.dispatchEvent(new Event("frame-sample-next"));
      await new Promise((done) => requestAnimationFrame(done));
    });
  await expect(tab).toHaveCount(0);
  await expect(answer).toHaveCount(1);
  expect(await answer.innerText()).toBe(before);

  await send(page, SECOND);
  await step(page, 13);
  await expect(confirmation).toHaveText(LARGER);
  await expect(answer).toHaveCount(2);
  expect(await keptId(page)).not.toBe(first);
});

test("a key leads into the box from every page", async ({ page }) => {
  const { box, tab } = await open(page, "/dashboard/samples/first");
  const notes = page.getByRole("textbox", { name: "Notes" });
  for (const key of ["Control+Enter", "Meta+Enter"]) {
    await box.fill(QUESTION);
    await notes.focus();
    await expect(notes).toBeFocused();
    await page.keyboard.press(key);
    await expect(box, key).toBeFocused();
    await expect(box, key).toHaveValue(QUESTION);
    // Pressed in the box it changes nothing either.
    await page.keyboard.press(key);
    await expect(box, key).toBeFocused();
    await expect(box, key).toHaveValue(QUESTION);
    await expect(tab, key).toHaveCount(0);
  }
  for (const key of ["Control+Shift+Enter", "Control+Alt+Enter"]) {
    await notes.focus();
    await page.keyboard.press(key);
    await expect(notes, key).toBeFocused();
  }
});
