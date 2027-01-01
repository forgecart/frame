import { expect, test, type Locator, type Page } from "@playwright/test";

import type {
  StreamAnswerLine,
  StreamToolLine,
} from "../src/type/stream/stream.types.ts";

/** Opens a state of the sheet, once its page can be used, with what a person meets on it. */
async function open(page: Page, state: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/parts/stream-tool-run/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    row: page.getByTestId("stream-tool-run"),
    toggle: page.getByTestId("stream-tool-run-toggle"),
    list: page.getByTestId("stream-tool-run-steps"),
    step: page.getByTestId("stream-tool-step"),
    detail: page.getByTestId("stream-tool-step-detail"),
    give: (lines: readonly StreamAnswerLine[]) =>
      page.evaluate((detail) => {
        window.dispatchEvent(new CustomEvent("frame-tool-lines", { detail }));
      }, lines),
  };
}

/** A made-up step, whose words say its name and where it stands. */
const stepOf = (
  name: string,
  status: StreamToolLine["status"],
  more: Partial<StreamToolLine> = {},
): StreamToolLine => ({
  kind: "tool",
  entryId: name,
  toolId: `call-${name}`,
  lane: null,
  words: {
    running: `Doing ${name}`,
    done: `Did ${name}`,
    failed: `Could not do ${name}`,
    unfinished: `Did not finish ${name}`,
    icon: "lucide--pencil",
  },
  detail: null,
  status,
  ...more,
});

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return box;
}

test("CPNL-0158 each step says in words and with a sign where it stands, and a closed row is not reached with the keyboard", async ({
  page,
}) => {
  const { toggle, list, step, give } = await open(page, "given");
  await give([
    stepOf("one", "running"),
    stepOf("two", "done"),
    stepOf("three", "failed"),
    stepOf("four", "unfinished"),
    { kind: "text", entryId: "text", text: "Now the next." },
    stepOf("five", "done"),
  ]);
  await expect(toggle).toHaveCount(2);
  const first = toggle.first();
  const around = list.first().locator("..");

  await expect(first).toHaveAttribute("aria-expanded", "false");
  await expect(around).toHaveAttribute("inert");
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(toggle.nth(1)).toBeFocused();

  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await expect(first).toHaveAttribute(
    "aria-controls",
    (await around.getAttribute("id")) ?? "",
  );
  await expect(around).not.toHaveAttribute("inert");
  const steps = list.first().getByTestId("stream-tool-step");
  await expect(steps).toHaveText([
    "Doing one…",
    "Did two",
    "Could not do three",
    "Did not finish four",
  ]);
  const signs = await steps.evaluateAll((items) =>
    items.map((item) => {
      const sign = item.querySelector(".iconify");
      return sign ? getComputedStyle(sign).maskImage : "none";
    }),
  );
  expect(signs).not.toContain("none");
  expect(new Set(signs).size).toBe(4);
  for (const item of await step.locator(".iconify").all())
    expect((await item.boundingBox())?.width).toBe(14);

  // No step is a button: the keyboard goes past an open list as well.
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(toggle.nth(1)).toBeFocused();
});

test("CPNL-0159 an open row stays open while its step comes to its end and others join it", async ({
  page,
}) => {
  const { toggle, step, give } = await open(page, "given");
  const expectOpen = async (words: string[]) => {
    await expect(step).toHaveText(words);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const item of await step.all()) await expect(item).toBeVisible();
  };
  await give([stepOf("one", "running")]);
  await toggle.click();
  await expectOpen(["Doing one…"]);

  const done = stepOf("one", "done");
  await give([done]);
  await expectOpen(["Did one"]);

  await give([done, stepOf("two", "done"), stepOf("three", "running")]);
  await expectOpen(["Did one", "Did two", "Doing three…"]);
  await expect(step).toHaveCount(3);
});

test("CPNL-0160 a step says what it was called with in one line of plain text, and nothing in it can be opened", async ({
  page,
}) => {
  const { toggle, step, detail, give } = await open(page, "given");
  const asked = '{ "title": "**Larger** <b>now</b>" }';
  // Also where a line brings the whole of it, only the one line of it is drawn.
  const whole = {
    asked: { text: "All that was asked", isCut: false },
    came: { text: "All that came back", isCut: true },
  };
  await give([
    stepOf("one", "done", { detail: asked, ...whole }),
    stepOf("two", "done"),
  ]);
  await toggle.click();
  await expect(detail).toHaveCount(1);
  await expect(detail).toBeVisible();
  expect(await detail.textContent()).toBe(asked);
  await expect(detail).toHaveAttribute("title", asked);
  await expect(detail.locator("b, strong")).toHaveCount(0);

  await expect(step.getByRole("button")).toHaveCount(0);
  await step.first().click();
  await expect(step).toHaveText([`Did one${asked}`, "Did two"]);
});

test("the arrow turns with the row, and a press closes it again", async ({
  page,
}) => {
  const { toggle, step, give } = await open(page, "given");
  await give([stepOf("one", "done"), stepOf("two", "done")]);
  const arrow = toggle.locator(".lucide--chevron-right");
  await expect(arrow).toHaveCSS("rotate", "none");
  await toggle.click();
  await expect(arrow).toHaveCSS("rotate", "90deg");
  await expect(step.locator(".lucide--chevron-right")).toHaveCount(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(arrow).toHaveCSS("rotate", "none");
  await expect(step.first()).not.toBeInViewport();

  // Where movement is welcome it takes its time.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(arrow).toHaveCSS("transition-property", "rotate");
  await expect(arrow).toHaveCSS("transition-duration", "0.2s");
});

test("on a phone the words of a step wrap, and its detail is cut at the edge of the list", async ({
  page,
}) => {
  const { toggle, list, step, detail, give } = await open(page, "given");
  await page.setViewportSize({ width: 390, height: 844 });
  await give([
    stepOf("a step whose words need more than one line of a phone", "done", {
      detail: "a/path/that/is/longer/than/one/line/of/a/phone/and/is/cut.json",
    }),
  ]);
  await toggle.click();
  await expect(list).toHaveCSS("overflow", "hidden");
  const words = await boxOf(step.getByText(/^Did a step/));
  expect(words.height).toBe(2 * 24);
  const { x, width } = await boxOf(list);
  expect(x + width).toBe(390 - 24);
  const line = await boxOf(detail);
  expect(line.height).toBe(20);
  expect(line.x + line.width).toBeLessThanOrEqual(x + width);
  expect(await detail.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(
    true,
  );
});

test("each thing the assistant did is a step of its own, with its detail below its words", async ({
  page,
}) => {
  const { toggle, step, detail, give } = await open(page, "given");
  await give([
    stepOf("the first", "done", { detail: "cups.json" }),
    stepOf("the second", "done"),
  ]);
  await expect(toggle).toHaveText("Used 2 tools");
  await toggle.click();
  await expect(step).toHaveCount(2);
  const first = await boxOf(step.getByText("Did the first", { exact: true }));
  const below = await boxOf(detail);
  const second = await boxOf(step.getByText("Did the second", { exact: true }));
  expect(below.x).toBe(first.x);
  expect(below.y).toBeGreaterThanOrEqual(first.y + first.height);
  expect(second.y).toBeGreaterThanOrEqual(below.y + below.height);
});
