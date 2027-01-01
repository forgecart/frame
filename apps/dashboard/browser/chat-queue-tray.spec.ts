import { expect, test, type Locator, type Page } from "@playwright/test";

/** A made-up message, with the number of its pictures. */
interface Message {
  id: string;
  text: string;
  pictures?: number;
  runId?: string;
}

/** What the tray is given. What is left out is empty or false. */
interface Queue {
  threadId?: string;
  waiting?: readonly Message[];
  unsent?: readonly Message[];
  takingBack?: readonly string[];
  takenBack?: readonly string[];
}

/** The message with this number, and the work on it. */
const message = (number: number, more: Partial<Message> = {}): Message => ({
  id: `message-${number}`,
  text: `Message ${number}`,
  runId: `run-${number}`,
  ...more,
});

/** So many messages, from the first on. */
const messages = (count: number) =>
  Array.from({ length: count }, (_, index) => message(index + 1));

/** Opens a state of the sheet, once its page can be used, with what a person meets there. */
async function open(page: Page, state = "given") {
  await page.goto(`/parts/chat-queue-tray/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    tray: page.getByTestId("chat-queue"),
    live: page.getByTestId("chat-queue-live"),
    row: page.getByTestId("chat-queue-item"),
    text: page.getByTestId("chat-queue-text"),
    files: page.getByTestId("chat-queue-files"),
    more: page.getByTestId("chat-queue-more"),
    /** The button of the first row and of the second: both have today's one name. */
    takeBack: page
      .getByTestId("chat-queue-item")
      .nth(0)
      .getByRole("button", { name: "Remove queued message" }),
    takeAway: page
      .getByTestId("chat-queue-item")
      .nth(1)
      .getByRole("button", { name: "Remove queued message" }),
    box: page.getByRole("textbox", { name: "Box" }),
    told: page.getByTestId("told"),
    give: (queue: Queue) =>
      page.evaluate((detail) => {
        window.dispatchEvent(new CustomEvent("frame-queue", { detail }));
      }, queue),
  };
}

/** Takes every message away and holds every movement of the page as soon as the tray goes. */
async function emptyAndHold(page: Page) {
  await page.evaluate(async () => {
    const tray = document.querySelector('[data-testid="chat-queue"]')!;
    const goes = new Promise<void>((told) => {
      new MutationObserver((_, observer) => {
        if (!tray.classList.contains("fc-chat-pieces-out")) return;
        observer.disconnect();
        told();
      }).observe(tray, { attributeFilter: ["class"] });
    });
    window.dispatchEvent(new CustomEvent("frame-queue", { detail: {} }));
    await goes;
    for (const movement of document.getAnimations()) movement.pause();
  });
}

const rightEdgeOf = (part: Locator) =>
  part.evaluate((element) => element.getBoundingClientRect().right);

test("CPNL-0222 three messages stand there and the others behind a button, and another conversation is told to nobody", async ({
  page,
}) => {
  const { live, text, more, give } = await open(page);
  await give({ waiting: messages(5) });
  await expect(text).toHaveText(["Message 1", "Message 2", "Message 3"]);
  await expect(more).toHaveText("+2 more");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(live).toHaveText("Message queued, 5 waiting");

  await more.click();
  await expect(text).toHaveText(messages(5).map((one) => one.text));
  await expect(more).toHaveText("Fewer");
  await expect(more).toHaveAttribute("aria-expanded", "true");

  await give({ waiting: messages(3) });
  await expect(text).toHaveCount(3);
  await expect(more).toHaveCount(0);
  await give({ waiting: messages(4) });
  await expect(text).toHaveText(["Message 1", "Message 2", "Message 3"]);
  await expect(more).toHaveText("+1 more");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(live).toHaveText("Message queued, 4 waiting");

  await give({ threadId: "two", waiting: [message(6), message(7)] });
  await expect(text).toHaveText(["Message 6", "Message 7"]);
  await expect(live).toBeEmpty();

  const opened = await open(page, "one");
  await expect(opened.text).toHaveText(["Make the title larger"]);
  await expect(opened.live).toBeEmpty();
});

test("CPNL-0223 a message that is not sent says so, and one that is being taken back takes no second press", async ({
  page,
}) => {
  const { row, box, told, takeBack, takeAway, give } = await open(page);
  const queue = { waiting: [message(1)], unsent: [message(2)] };
  await give(queue);
  await expect(row).toHaveCount(2);
  await expect(row.nth(0)).not.toContainText("Not sent yet");
  await expect(row.nth(0)).not.toHaveAttribute("data-unsent");
  await expect(row.nth(1)).toContainText("Not sent yet");
  await expect(row.nth(1)).toHaveAttribute("data-unsent");

  await box.focus();
  await takeBack.click();
  await expect(told).toHaveText("back run-1");
  await expect(box).toBeFocused();
  await takeAway.click();
  await expect(told).toHaveText("back run-1, away message-2");
  await expect(box).toBeFocused();

  await give({ ...queue, takingBack: ["run-1"] });
  await expect(row).toHaveCount(2);
  await expect(takeBack).toHaveAttribute("aria-disabled", "true");
  // Without `force` the press would wait until the button is no longer disabled.
  await takeBack.click({ force: true });
  await expect(box).toBeFocused();
  await takeBack.focus();
  await page.keyboard.press("Enter");
  await expect(takeBack).toBeFocused();
  // A press that tells something is told after the two that must not have.
  await takeAway.click();
  await expect(told).toHaveText("back run-1, away message-2, away message-2");
});

test("CPNL-0226 a message stands on one line as plain text, and the tray goes with its last one", async ({
  page,
}) => {
  const { tray, live, row, text, files, give } = await open(page);
  const plain = "<b>Larger</b>\nand blue";
  await give({
    waiting: [
      message(1, { text: plain, pictures: 1 }),
      message(2, { pictures: 2 }),
    ],
  });
  await expect(files).toHaveText(["1 file", "2 files"]);
  expect(await text.first().evaluate((element) => element.textContent)).toBe(
    plain,
  );
  await expect(tray.locator("b")).toHaveCount(0);
  expect(
    await row
      .first()
      .evaluate((element) => element.getBoundingClientRect().height),
  ).toBe(32);
  await expect(tray).not.toContainClass("fc-chat-pieces-out");

  await emptyAndHold(page);
  await expect(tray).toContainClass("fc-chat-pieces-out");
  await expect(text).toHaveCount(2);

  await page.evaluate(() => {
    for (const movement of document.getAnimations()) movement.finish();
  });
  await expect(tray).toHaveCount(0);
  await expect(live).toHaveText("Queued message sent");
});

for (const width of [1280, 390])
  test.describe(`in a window of ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("a long message is cut, and its button stays in the window", async ({
      page,
    }) => {
      const { text, takeBack, give } = await open(page);
      await give({ waiting: [message(1, { text: "a".repeat(500) })] });
      await expect(text).toHaveText("a".repeat(500));
      const { scrollWidth, clientWidth } = await text.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(scrollWidth).toBeGreaterThan(clientWidth);
      expect(await rightEdgeOf(takeBack)).toBeLessThanOrEqual(
        await rightEdgeOf(page.locator("footer")),
      );
    });
  });
