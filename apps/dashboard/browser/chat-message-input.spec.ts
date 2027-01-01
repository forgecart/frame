import { expect, test, type Locator, type Page } from "@playwright/test";

const PHONE = { width: 390, height: 844 };

/** The height of the box with so many lines in it, and how high a line is. */
const ONE_LINE = 32;
const LINE = 24;

/** Opens the box of the sheet that is there to be tried, once its page can be used. */
async function open(page: Page, size?: { width: number; height: number }) {
  if (size) await page.setViewportSize(size);
  await page.goto("/parts/chat-message-input/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return partsOf(page);
}

function partsOf(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  return {
    card: page.getByTestId("chat-composer"),
    box: page.getByRole("textbox", { name: "Ask the assistant" }),
    /** They are found by their mark: one that is `inert` has no role. */
    arrow: page.getByTestId("chat-send-button"),
    stop: page.getByTestId("chat-stop-button"),
    button,
    setting: (name: string) =>
      page.getByRole("checkbox", { name, exact: true }),
    /** Every text that was sent so far. */
    expectSent: (...texts: string[]) =>
      expect(page.getByTestId("sent")).toHaveText(JSON.stringify(texts)),
    expectStops: (count: number) =>
      expect(page.getByTestId("stops")).toHaveText(String(count)),
  };
}

async function expectHeight(box: Locator, height: number) {
  await expect
    .poll(() => box.evaluate((element) => element.clientHeight))
    .toBe(height);
}

/** The caret stands in the box, behind so many signs. */
async function expectCaret(box: Locator, place: number) {
  await expect(box).toBeFocused();
  expect(
    await box.evaluate((element: HTMLTextAreaElement) => [
      element.selectionStart,
      element.selectionEnd,
    ]),
  ).toEqual([place, place]);
}

/** Sends the box an Enter that no keyboard of a test has, and says whether its default was prevented. */
function enter(
  box: Locator,
  more: EventInit & { isComposing?: boolean; keyCode?: number } = {},
) {
  return box.evaluate(
    (element, init) =>
      !element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
          ...init,
        }),
      ),
    more,
  );
}

/** Presses a button as a script does: the focus stays where it is. */
function pressFromAfar(button: Locator) {
  return button.evaluate((element: HTMLElement) => element.click());
}

test("CPNL-0200 Enter sends the words once, without the blanks around them, and leaves an empty box with the caret in it", async ({
  page,
}) => {
  const { box, expectSent } = await open(page);
  await box.click();
  await page.keyboard.type("  make the title larger  ");
  await page.keyboard.press("Enter");
  await expectSent("make the title larger");
  await expect(box).toHaveValue("");
  await expectHeight(box, ONE_LINE);
  await expectCaret(box, 0);

  await page.keyboard.press("Enter");
  await page.keyboard.type("once more");
  await expect(box).toHaveValue("once more");
  await expectSent("make the title larger");
});

test("CPNL-0201 Enter with Shift, Command or Control, while a word is composed, or in a box without words sends nothing", async ({
  page,
}) => {
  const { box, expectSent } = await open(page);
  await box.click();
  await page.keyboard.type("one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(box).toHaveValue("one\ntwo");

  await page.evaluate(() => {
    document.addEventListener("keydown", (event) => {
      if (event.key === "Enter")
        document.title = `${event.metaKey ? "Command" : "Control"} ${event.defaultPrevented}`;
    });
  });
  await page.keyboard.press("Control+Enter");
  await expect(page).toHaveTitle("Control false");
  await page.keyboard.press("Meta+Enter");
  await expect(page).toHaveTitle("Command false");
  await expectSent();

  await box.fill("one");
  for (const composed of [{ isComposing: true }, { keyCode: 229 }]) {
    expect(await enter(box, composed)).toBe(false);
    await expect(box).toHaveValue("one");
  }
  await expectSent();

  for (const blank of ["", "   "]) {
    await box.fill(blank);
    await page.keyboard.press("Enter");
    await expect(box).toHaveValue(blank);
  }
  await expectSent();

  // The same event without those marks is an Enter like any other.
  await box.fill("one");
  expect(await enter(box)).toBe(true);
  await expectSent("one");
});

test("CPNL-0202 the box grows with its lines up to four, scrolls from the fifth on, and is one line high again after a send", async ({
  page,
}) => {
  const { box, expectSent } = await open(page);
  const scrolls = () =>
    box.evaluate((element) => element.scrollHeight > element.clientHeight);
  await box.click();
  await expectHeight(box, ONE_LINE);
  for (const lines of [1, 2, 3, 4, 5]) {
    if (lines > 1) await page.keyboard.press("Shift+Enter");
    await page.keyboard.type(`line ${lines}`);
    await expectHeight(box, ONE_LINE + LINE * (Math.min(lines, 4) - 1));
    expect(await scrolls(), `${lines} lines`).toBe(lines === 5);
  }
  await page.keyboard.press("Enter");
  await expectSent("line 1\nline 2\nline 3\nline 4\nline 5");
  await expectHeight(box, ONE_LINE);

  await page.setViewportSize(PHONE);
  await expect(box).toHaveAttribute("placeholder", /^Ask the assistant — /);
  await expectHeight(box, ONE_LINE);
  expect(await box.evaluate((element) => element.scrollHeight)).toBe(ONE_LINE);
});

test("CPNL-0203 the arrow is there as soon as a word is, and a press on it leaves the caret in the box", async ({
  page,
}) => {
  const { box, arrow, button, expectSent } = await open(page);
  await expect(arrow).toHaveAttribute("inert");
  await expect(arrow).toHaveCSS("opacity", "0");
  const { width } = (await box.boundingBox())!;
  await box.click();
  await page.keyboard.type("  ");
  await expect(box).toHaveValue("  ");
  await expect(arrow).toHaveAttribute("inert");

  await page.keyboard.type("m");
  await expect(arrow).not.toHaveAttribute("inert");
  await expect(arrow).toHaveAccessibleName("Send");
  await expect(arrow).toHaveCSS("opacity", "1");
  // Its place was free all the while.
  expect((await box.boundingBox())!.width).toBe(width);

  await button("Send").click();
  await expectSent("m");
  await expect(box).toHaveValue("");
  await expectCaret(box, 0);
  await expect(arrow).toHaveAttribute("inert");
});

test("CPNL-0204 what is not taken or cannot go stays in the box, and a closed box takes no letter", async ({
  page,
}) => {
  const { box, arrow, button, setting, expectSent } = await open(page);
  await box.fill("  make it blue ");
  await setting("taken").uncheck();
  await expect(box).not.toBeFocused();
  await button("Send").click();
  await expectSent("make it blue");
  await expect(box).toHaveValue("  make it blue ");
  await expect(box).toBeFocused();
  await page.keyboard.press("Enter");
  await expectSent("make it blue", "make it blue");
  await expect(box).toHaveValue("  make it blue ");

  await setting("taken").check();
  await setting("sendable").uncheck();
  await expect(arrow).toHaveCSS("opacity", "0.7");
  await expect(box).not.toBeFocused();
  await button("Send").click();
  await expect(box).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(box).toHaveValue("  make it blue ");
  await expectSent("make it blue", "make it blue");

  await setting("sendable").check();
  await setting("disabled").check();
  await expect(box).toBeDisabled();
  await expect(arrow).toBeDisabled();
  await box.click({ force: true });
  await page.keyboard.type("red");
  await page.keyboard.press("Enter");
  await expect(box).toHaveValue("  make it blue ");
  await expectSent("make it blue", "make it blue");
});

test("CPNL-0208 Stop tells it once and keeps what was typed, and while it is being stopped the button takes no second press", async ({
  page,
}) => {
  const { box, arrow, stop, button, setting, expectStops, expectSent } =
    await open(page);
  await expect(stop).toHaveCount(0);
  await expect(arrow).toHaveAttribute("data-queueing", "false");
  await box.fill("make it blue");
  await setting("queueing").check();
  await expect(box).toHaveAttribute(
    "placeholder",
    "Queue a message — it sends when the assistant finishes",
  );
  await expect(arrow).toHaveAccessibleName("Queue message");
  await expect(arrow).toHaveAttribute("data-queueing", "true");

  await setting("stoppable").check();
  await expect(box).not.toBeFocused();
  await button("Stop").click();
  await expectStops(1);
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("make it blue");

  await expect(stop).not.toHaveAttribute("aria-busy");
  await setting("stopping").check();
  await expect(stop).toHaveAccessibleName("Stopping…");
  await expect(stop).toHaveAttribute("title", "Stopping…");
  await expect(stop).toHaveAttribute("aria-busy", "true");
  await expect(stop).toHaveAttribute("aria-disabled", "true");
  await expect(stop.locator(".loading-spinner")).toBeVisible();
  // `click` waits for a button that is not `aria-disabled`; a person does not.
  await stop.click({ force: true });
  await stop.focus();
  await page.keyboard.press("Enter");
  await expect(stop).toBeFocused();

  // The next press that counts is the second.
  await setting("stopping").uncheck();
  await setting("disabled").check();
  await button("Stop").click();
  await expectStops(2);
  await expect(box).toHaveValue("make it blue");
  await expectSent();
});

test("CPNL-0209 a prepared sentence goes behind what was typed and is not sent, and a draft takes its place without taking the focus", async ({
  page,
}) => {
  const { box, arrow, button, setting, expectSent } = await open(page);
  const both = "make it blue\nmake the title larger";
  await box.fill("make it blue");
  await button("Put a sentence").click();
  await expect(box).toHaveValue(both);
  await expectCaret(box, both.length);
  await expectHeight(box, ONE_LINE + LINE);
  await button("Put a sentence").click();
  await expect(box).toHaveValue(both);

  const draft = "A kept draft";
  await button("Hold a draft").click();
  await expect(box).toHaveValue(draft);
  await expect(button("Hold a draft")).toBeFocused();
  await expectHeight(box, ONE_LINE);

  // With the caret in the box it stands behind the draft.
  await box.fill("blue");
  await page.keyboard.press("Home");
  await pressFromAfar(button("Hold a draft"));
  await expect(box).toHaveValue(draft);
  await expectCaret(box, draft.length);

  await setting("disabled").check();
  await button("Put a sentence").click();
  await expect(box).toHaveValue(draft);
  await expect(box).not.toBeFocused();

  // An empty box has the arrow with the sentence.
  await setting("disabled").uncheck();
  await box.fill("");
  await expect(arrow).toHaveAttribute("inert");
  await button("Put a sentence").click();
  await expect(box).toHaveValue("make the title larger");
  await expect(arrow).not.toHaveAttribute("inert");
  await expectSent();
});

test("CPNL-0211 the Tab key goes from what stands over the box to the arrow, and only the buttons draw a ring", async ({
  page,
}) => {
  const { card, box, button, setting } = await open(page);
  await setting("stoppable").check();
  await box.fill("make it blue");
  await expect(card.locator("textarea")).toHaveCount(1);

  await button("Hold a draft").focus();
  for (const part of [
    button("Over"),
    button("Before"),
    box,
    button("Behind"),
    button("Stop"),
    button("Beside"),
    button("Send"),
  ]) {
    await page.keyboard.press("Tab");
    await expect(part).toBeFocused();
    if (part !== box) {
      await expect(part).not.toHaveCSS("outline-style", "none");
      await expect(part).not.toHaveCSS("outline-width", "0px");
      continue;
    }
    for (const plain of [box, card]) {
      await expect(plain).toHaveCSS("outline-style", "none");
      await expect(plain).toHaveCSS("box-shadow", "none");
    }
  }
});

test("a prepared sentence behind more lines than the box shows is in sight", async ({
  page,
}) => {
  const { box, button } = await open(page);
  await box.fill("1\n2\n3\n4\n5\n6");
  await box.evaluate((element) => {
    element.scrollTop = 0;
  });
  await pressFromAfar(button("Put a sentence"));
  await expect(box).toHaveValue(/\nmake the title larger$/);
  expect(
    await box.evaluate(
      ({ scrollHeight, scrollTop, clientHeight }) =>
        scrollHeight - scrollTop - clientHeight,
    ),
  ).toBeLessThan(1);
});

test("what a person types before the page is ready stays, and the box fits it", async ({
  page,
}) => {
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/*.js*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/parts/chat-message-input/tried?look=light", {
    waitUntil: "commit",
  });
  const { box, arrow, expectSent } = partsOf(page);
  await box.click();
  await page.keyboard.type("one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(arrow).toHaveAttribute("inert");

  letGo();
  await expect(arrow).not.toHaveAttribute("inert");
  await expectHeight(box, ONE_LINE + LINE);
  await expect(box).toHaveValue("one\ntwo");
  await page.keyboard.press("Enter");
  await expectSent("one\ntwo");
});
