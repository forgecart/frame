import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const QUESTION = "Make the title larger";
const SECOND = "And the button";
const LARGER = "The title of your home page is larger now.";
const LOST = "No connection — trying again.";
const ARCHIVED =
  "This conversation is archived — it can be read, not continued.";

/** Where the browser keeps which conversation is open. */
const KEY = "__FORGECART_GLOBAL_CHAT_SESSION__";

test.use({ viewport: { width: 1280, height: 720 } });

/** The window of a page that keeps whether the made-up assistant waits for its next step. */
interface SteppedWindow extends Window {
  isStepAwaited?: boolean;
}

/** From the next page on the made-up answers are those of this state. */
async function choose(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
}

test.beforeEach(async ({ page, baseURL }) => {
  await choose(page, "chat-by-hand", baseURL);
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

/** What stands over the box and in it, and the lines of the conversation. */
function partsOf(page: Page) {
  const bar = page.getByTestId("command-bar");
  const tray = bar.getByTestId("chat-queue");
  return {
    box: bar.getByRole("textbox", { name: "Ask the assistant" }),
    confirmation: page.getByTestId("chat-confirmation"),
    tab: page.getByTestId("command-bar-errand"),
    tray,
    head: tray.getByTestId("chat-queue-head"),
    row: tray.getByTestId("chat-queue-item"),
    remove: tray.getByRole("button", { name: "Remove queued message" }),
    live: bar.getByTestId("chat-queue-live"),
    offline: bar.getByTestId("command-bar-offline"),
    archived: bar.getByTestId("chat-archived-line"),
    question: page.getByRole("article", { name: "You said" }),
    answer: page.getByRole("article", { name: "The assistant answered" }),
  };
}

/** Opens the dashboard, once the browser has taken the page over and the column stands still. */
async function open(page: Page) {
  await page.goto("/dashboard");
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

test("a message that waits stands over the box until it has its turn", async ({
  page,
}) => {
  const { tab, tray, head, row, live, question } = await open(page);
  await send(page, QUESTION);
  await expect(tab).toHaveCount(1);
  await step(page, 3);
  await expect(tray).toHaveCount(0);

  await send(page, SECOND);
  await expect(head).toHaveText(
    "Queued · 1 — sends when the assistant finishes",
  );
  await expect(row).toHaveText([SECOND]);
  await expect(live).toHaveText("Message queued, 1 waiting");

  await step(page, 9);
  await expect(row).toHaveText([SECOND]);
  await step(page);
  await expect(tray).toHaveCount(0);
  await expect(live).toHaveText("Queued message sent");
  await expect(tab).toHaveCount(1);
  await expect(question).toHaveCount(1);
});

test("a message that was taken back is never begun", async ({ page }) => {
  const { box, confirmation, tab, tray, row, remove, live, question, answer } =
    await open(page);
  await send(page, QUESTION);
  await step(page, 3);
  await send(page, SECOND);
  await expect(row).toHaveText([SECOND]);
  await remove.click();
  await expect(row).toHaveCount(0);
  await expect(tray).toHaveCount(0);
  await expect(live).toHaveText("Queued message removed");
  await expect(box).toBeFocused();

  await step(page, 10);
  await expect(confirmation).toHaveText(LARGER);
  await expect(tab).toHaveCount(0);
  await atRest(page);
  await expect(question).toHaveCount(1);
  await expect(answer).toHaveCount(1);
});

test("CPNL-0337 a lost connection is said, and a message that was not sent never looks as if it were", async ({
  page,
  baseURL,
}) => {
  await choose(page, "chat-offline", baseURL);
  const { box, tab, tray, head, row, remove, offline } = await open(page);
  await send(page, QUESTION);
  await expect(tab).toHaveCount(1);
  await expect(tray).toHaveCount(0);

  // Nobody has answered for 3 seconds.
  await expect(offline).toContainText(LOST, { timeout: 10_000 });
  await expect(offline.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(box).toBeDisabled();
  await expect(tab).toHaveCount(0);
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(QUESTION);
  await expect(row).toContainText("Not sent yet");
  await expect(head).toHaveCount(0);

  await remove.click();
  await expect(tray).toHaveCount(0);
  await atRest(page);
  await expect(offline).toContainText(LOST);
  await expect(box).toBeDisabled();
});

test("CPNL-0335 a conversation that was put aside takes no message and leads to a new one", async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => localStorage.setItem(key, "thread-4"), KEY);
  const { box, confirmation, archived, answer } = await open(page);
  await expect(archived).toHaveCount(0);
  await box.focus();
  await expect(archived).toContainText(ARCHIVED);
  await expect(box).toBeDisabled();

  await archived.getByRole("button", { name: "New chat" }).click();
  await expect(archived).toHaveCount(0);
  await expect(box).toBeFocused();
  await page.keyboard.type(QUESTION);
  await page.keyboard.press("Enter");
  await step(page, 13);
  await expect(confirmation).toHaveText(LARGER);
  await expect(answer).toContainText(LARGER);

  // The box takes a message again, so by then it is known which conversation is open.
  const anew = await open(page);
  await send(page, SECOND);
  await expect(anew.tab).toHaveCount(1);
  await step(page);
  await expect(anew.question).toContainText(SECOND);
  await expect(anew.archived).toHaveCount(0);
});
