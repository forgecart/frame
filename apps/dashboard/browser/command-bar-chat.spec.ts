import type { Page } from "@playwright/test";

import { atRest } from "./at-rest.ts";
import { expect, test } from "./dashboard-test.ts";

const FIRST = "/dashboard/samples/first";
const QUESTION = "Make the title larger";
const LARGER = "The title of your home page is larger now.";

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

/** What a person meets on a page of the dashboard who talks to the assistant. */
function partsOf(page: Page) {
  const bar = page.getByTestId("command-bar");
  const tab = page.getByTestId("command-bar-errand");
  const answer = page.getByRole("article", { name: "The assistant answered" });
  return {
    bar,
    composer: page.getByTestId("chat-composer"),
    box: bar.getByRole("textbox", { name: "Ask the assistant" }),
    confirmation: page.getByTestId("chat-confirmation"),
    stop: bar.getByRole("button", { name: "Stop", exact: true }),
    /** The button behind the box; the tab can have the same name. */
    show: page.getByTestId("command-bar-answer-show"),
    tab,
    /** What the tab says now. A line that goes stands before it for a moment. */
    tabLine: tab.locator('[class*="fc-errand-lines"] > *').last(),
    /** The opened pages and the lines of the conversation, from the top to the foot. */
    articles: page.getByRole("article"),
    question: page.getByRole("article", { name: "You said" }),
    answer,
    prose: answer.getByTestId("stream-answer-prose"),
    tools: answer.getByTestId("stream-tool-run-toggle"),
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

/** Presses a row of the person's menu. */
async function pressInMenu(
  page: Page,
  role: "menuitem" | "menuitemradio",
  name: string,
) {
  await page.getByTestId("sidebar").getByTestId("profile-menu-trigger").click();
  await page.getByTestId("profile-menu").getByRole(role, { name }).click();
}

test("CPNL-0328 a question and its answer come into the column with the first words, and a row says which tools are used", async ({
  page,
}) => {
  const { box, tabLine, articles, question, answer, prose, tools } =
    await open(page);
  await send(page, QUESTION);
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(tabLine).toHaveText("Let me check what I can do for you…");
  await expect(articles).toHaveCount(1);

  await step(page);
  await expect(articles).toHaveCount(3);
  await expect(question).toContainText(QUESTION);
  await expect(answer).toHaveCount(1);
  await expect(prose).toHaveText("I will look");
  await expect(prose).toHaveAttribute("aria-hidden", "true");
  await expect(tabLine).toHaveText("Let me check what I can do for you…");

  await step(page, 3);
  await expect(prose).toHaveText("I will look at your home page first.");
  await expect(prose).not.toHaveAttribute("aria-hidden");
  await expect(tabLine).toHaveText("Working on it…");

  await step(page);
  await expect(tabLine).toHaveText("Reading the Home page…");
  await expect(tools).toHaveText("Reading the Home page…");
  await step(page, 3);
  await expect(tools).toHaveText("Changed the Home page");
  await step(page);
  await expect(tools).toHaveText("Used 2 tools");
});

test("at the end the box says what was done, until the next letter", async ({
  page,
}) => {
  const { box, confirmation, tab, tabLine, answer, tools } = await open(page);
  await send(page, QUESTION);
  await step(page, 13);
  await expect(tabLine).toHaveText("Done");
  await expect(tab).toHaveCount(0);
  await expect(confirmation).toHaveText(LARGER);
  await expect(confirmation.locator("svg")).toBeVisible();

  const steps = answer.getByTestId("stream-tool-step");
  await expect(tools).toHaveText("Used 2 tools");
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  // A folded step is cut off by its row, and so out of sight.
  await expect(steps.first()).not.toBeInViewport();
  await tools.click();
  await expect(steps).toContainText([
    "Read the Home page",
    "Changed the Home page",
  ]);
  await expect(steps.first()).toBeInViewport({ ratio: 1 });
  await expect(steps.last()).toBeInViewport({ ratio: 1 });

  await box.press("a");
  await expect(confirmation).toHaveCount(0);
  await box.fill("");
  await expect(confirmation).toHaveCount(0);
});

test("a stop leaves the words that were there and says so", async ({
  page,
}) => {
  const { box, stop, answer, prose } = await open(page);
  await send(page, QUESTION);
  await step(page, 2);
  await expect(prose).toHaveText("I will look at your home");
  await stop.click();
  await expect(stop).toHaveCount(0);
  await expect(box).toBeFocused();
  await expect(answer.getByText("Stopped.", { exact: true })).toBeVisible();

  const before = await answer.innerText();
  expect(before).toContain("I will look at your home\n");
  for (let time = 1; time <= 5; time += 1)
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("frame-sample-next"));
      await new Promise((done) => requestAnimationFrame(done));
    });
  expect(await answer.innerText()).toBe(before);
  await expect(stop).toHaveCount(0);
});

test("the made-up assistant answers by itself", async ({ page, baseURL }) => {
  await choose(page, "signed-in", baseURL);
  const { confirmation } = await open(page);
  await send(page, QUESTION);
  // It takes about 4 seconds.
  await expect(confirmation).toHaveText(LARGER, { timeout: 15_000 });
});

test("an answer that only says it is done can be had with a button", async ({
  page,
}) => {
  const { box, tab, show, articles, question, answer } = await open(page);
  await send(page, QUESTION);
  await step(page, 3);
  await expect(box).toHaveAttribute(
    "placeholder",
    "Queue a message — it sends when the assistant finishes",
  );
  await send(page, "And the button");
  await expect(box).toHaveValue("");
  await atRest(page);
  await expect(articles).toHaveCount(3);

  await step(page, 10 + 13);
  await expect(tab).toHaveCount(0);
  await expect(show).toBeVisible();
  await expect(articles).toHaveCount(3);
  await show.click();
  await expect(articles).toHaveCount(5);
  await expect(question.last()).toContainText("And the button");
  await expect(answer.last()).toContainText(LARGER);
  await expect(show).toHaveCount(0);
});

test("the keyboard comes to the box when the tab or the button it stood on goes", async ({
  page,
}) => {
  const { box, tab, show } = await open(page);
  await send(page, QUESTION);
  await step(page, 3);
  await send(page, "And the button");
  await step(page, 10 + 12);
  await tab.getByRole("button").focus();
  await step(page);
  await expect(tab).toHaveCount(0);
  await expect(box).toBeFocused();

  await show.focus();
  await page.keyboard.press("Enter");
  await expect(show).toHaveCount(0);
  await expect(box).toBeFocused();
});

test("a message that is refused comes back into the box with the reason", async ({
  page,
  baseURL,
}) => {
  await choose(page, "chat-refused", baseURL);
  const { box, tab, articles } = await open(page);
  const messages = page.locator(".alert");
  await send(page, QUESTION);
  await expect(tab).toHaveCount(1);
  await box.pressSequentially("And the button");
  await step(page);
  await expect(box).toHaveValue(`${QUESTION}\n\nAnd the button`);
  await expect(messages).toHaveText(["The server said no."]);
  await expect(tab).toHaveCount(0);
  await expect(articles).toHaveCount(1);

  await send(page, "");
  await atRest(page);
  await expect(tab).toHaveCount(0);
  await expect(box).toHaveValue("");
});

test("words that were typed before the code of the page has come can be sent", async ({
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
  await page.goto("/dashboard", { waitUntil: "commit" });
  const { box, tab } = partsOf(page);
  await box.fill(QUESTION);
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(0);
  letGo();
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await expect(box).toHaveValue(QUESTION);
  await expect(box).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tab).toHaveCount(1);
  await expect(box).toHaveValue("");
});

test("SIDE-0010 the box stands in the bar on every page and in every window, and a page that is opened does not disturb the answer", async ({
  page,
}) => {
  for (const width of [1280, 820, 390]) {
    await page.setViewportSize({ width, height: 720 });
    await open(page);
    const { bar, composer, box, tabLine, articles, answer, confirmation } =
      await open(page, FIRST);
    const moment = `in a window of ${width} px`;
    await expect(composer, moment).toHaveCount(1);
    await expect(composer, moment).toBeInViewport({ ratio: 1 });
    await expect(bar.getByTestId("chat-composer"), moment).toHaveCount(1);
    await expect(box, moment).toHaveAttribute(
      "placeholder",
      width === 390
        ? "Ask the assistant"
        : "Ask the assistant — Enter to send, Shift+Enter for a new line",
    );

    await send(page, QUESTION);
    await step(page, 4);
    await expect(articles, moment).toHaveCount(3);
    await articles
      .first()
      .getByRole("link", { name: "Second page", exact: true })
      .click();
    await expect(articles, moment).toHaveCount(4);
    await expect(articles.last(), moment).toHaveAccessibleName("Second page");
    await atRest(page);

    await step(page, 9);
    await expect(articles, moment).toHaveCount(5);
    await expect(articles.nth(3), moment).toHaveAccessibleName("Second page");
    await expect(articles.last(), moment).toHaveAccessibleName(
      "The assistant answered",
    );
    await expect(articles.last(), moment).toContainText("Used 2 tools");
    await expect(articles.last(), moment).toContainText(LARGER);
    await expect(answer.first(), moment).toContainText(
      "I will look at your home page first.",
    );
    await expect(answer.first(), moment).not.toContainText("Used 2 tools");
    // The box of a telephone has no room for a whole line, so the tab says there what was done.
    if (width === 390) await expect(tabLine, moment).toHaveText(LARGER);
    else await expect(confirmation, moment).toHaveText(LARGER);
  }
});

test("signing out asks before a message is lost that was not sent, and a switch of the layout keeps it", async ({
  page,
}) => {
  const { box } = await open(page);
  const asked = page.getByRole("alertdialog");
  await box.fill("And the button");

  await pressInMenu(page, "menuitem", "Sign out");
  await expect(asked).toHaveAccessibleName("Sign out?");
  await page.getByTestId("confirm-modal-cancel").click();
  await expect(asked).toHaveCount(0);

  await pressInMenu(page, "menuitemradio", "Classic");
  await expect(page.getByRole("feed")).toHaveCount(0);
  await expect(asked).toHaveCount(0);
  await expect(box).toHaveValue("And the button");
});
