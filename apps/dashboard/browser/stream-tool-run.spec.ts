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
    stepToggle: page.getByTestId("stream-tool-step-toggle"),
    asked: page.getByTestId("stream-tool-step-asked"),
    came: page.getByTestId("stream-tool-step-came"),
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

const ASKED = { text: '{ "name": "cup" }', isCut: false };

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return box;
}

test("CPNL-0158 each step says in words and with a sign where it stands, and a closed row is not reached with the keyboard", async ({
  page,
}) => {
  const { toggle, list, step, stepToggle, give } = await open(page, "given");
  await give([
    stepOf("one", "running"),
    stepOf("two", "done", { asked: ASKED }),
    stepOf("three", "failed", { asked: ASKED }),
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

  await expect(stepToggle).toHaveCount(2);
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(stepToggle.first()).toBeFocused();
});

test("CPNL-0159 an open row stays open while its step comes to its end and others join it", async ({
  page,
}) => {
  const { toggle, step, stepToggle, give } = await open(page, "given");
  const expectOpen = async (words: string[]) => {
    await expect(step).toHaveText(words);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const item of await step.all()) await expect(item).toBeVisible();
  };
  await give([stepOf("one", "running")]);
  await expect(stepToggle).toHaveCount(0);
  await toggle.click();
  await expectOpen(["Doing one…"]);

  await give([stepOf("one", "running", { asked: ASKED })]);
  await expect(stepToggle).toHaveCount(1);
  await expectOpen(["Doing one…"]);

  const done = stepOf("one", "done", { asked: ASKED });
  await give([done]);
  await expectOpen(["Did one"]);

  await give([done, stepOf("two", "done"), stepOf("three", "running")]);
  await expectOpen(["Did one", "Did two", "Doing three…"]);
  await expect(step).toHaveCount(3);
});

test("CPNL-0160 an opened step shows what was asked and what came back as plain text, and says what was cut", async ({
  page,
}) => {
  const { step, asked, came } = await open(page, "step-open");
  await expect(asked).toBeVisible();
  expect(await asked.textContent()).toBe(
    '{ "title": "**Larger** <b>now</b>" }',
  );
  await expect(asked.locator("b, strong")).toHaveCount(0);
  await expect(step.getByText("What was asked", { exact: true })).toHaveCount(
    1,
  );
  await expect(step.getByText("What came back", { exact: true })).toHaveCount(
    1,
  );

  await expect(came).toContainText("Line 40 of the hero section");
  await came.hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => came.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);

  const cut = page.getByText("Cut here. The beginning is shown.", {
    exact: true,
  });
  await expect(cut).toHaveCount(1);
  await expect(cut).toBeVisible();
  const box = await boxOf(came);
  expect((await boxOf(cut)).y).toBeGreaterThanOrEqual(box.y + box.height);
});

test("the arrow of a step turns with its own step, not with the row, and a press closes each again", async ({
  page,
}) => {
  const { toggle, stepToggle, asked, came, step, give } = await open(
    page,
    "given",
  );
  await give([stepOf("one", "done", { asked: ASKED }), stepOf("two", "done")]);
  const arrowOf = (button: Locator) => button.locator(".lucide--chevron-right");
  await expect(arrowOf(toggle)).toHaveCSS("rotate", "none");
  await toggle.click();
  await expect(arrowOf(toggle)).toHaveCSS("rotate", "90deg");
  await expect(arrowOf(stepToggle)).toHaveCSS("rotate", "none");
  await expect(asked).toHaveCount(0);

  await stepToggle.click();
  await expect(stepToggle).toHaveAttribute("aria-expanded", "true");
  await expect(arrowOf(stepToggle)).toHaveCSS("rotate", "90deg");
  await expect(asked).toHaveText(ASKED.text);
  // What is missing of the two has no heading and no box.
  await expect(came).toHaveCount(0);
  await expect(step.getByText("What came back")).toHaveCount(0);

  await stepToggle.click();
  await expect(asked).toHaveCount(0);
  await expect(arrowOf(stepToggle)).toHaveCSS("rotate", "none");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(step.first()).not.toBeInViewport();

  // Where movement is welcome both arrows take the same time.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const arrow of [arrowOf(toggle), arrowOf(stepToggle)]) {
    await expect(arrow).toHaveCSS("transition-property", "rotate");
    await expect(arrow).toHaveCSS("transition-duration", "0.2s");
  }
});

test("the ring of a step that the keyboard reaches is not cut at the edges of the list", async ({
  page,
}) => {
  const { toggle, stepToggle, give } = await open(page, "given");
  await page.setViewportSize({ width: 390, height: 844 });
  await give([
    stepOf("a step whose words need more than one line of a phone", "done", {
      asked: ASKED,
      detail: "a/path/that/is/longer/than/one/line/of/a/phone/and/is/cut.json",
    }),
  ]);
  await toggle.click();
  const { x, y, width, height } = await boxOf(stepToggle);
  expect(x + width).toBe(390 - 24);
  const edges = [
    { x, y: y - 4, width, height: 4 },
    { x: x + width, y, width: 4, height },
  ];
  const shown = () =>
    Promise.all(edges.map((clip) => page.screenshot({ clip })));
  const before = await shown();
  await page.keyboard.press("Tab");
  await expect(stepToggle).toBeFocused();
  const after = await shown();
  expect(after.map((edge, at) => edge.equals(before[at]!))).toEqual([
    false,
    false,
  ]);
});

test("each thing that one step did stands on a line of its own below its words", async ({
  page,
}) => {
  const { toggle, step, give } = await open(page, "given");
  const { words } = stepOf("the first", "done");
  await give([
    stepOf("all", "done", {
      parts: [
        { words, detail: "cups.json" },
        { words: stepOf("the second", "done").words, detail: null },
      ],
    }),
  ]);
  await toggle.click();
  const all = await boxOf(step.getByText("Did all", { exact: true }));
  const first = await boxOf(step.getByText("Did the first", { exact: true }));
  const detail = await boxOf(step.getByText("cups.json", { exact: true }));
  const second = await boxOf(step.getByText("Did the second", { exact: true }));
  expect(first.y).toBeGreaterThanOrEqual(all.y + all.height);
  expect(detail.x).toBeGreaterThanOrEqual(first.x + first.width);
  expect(detail.y).toBeLessThan(first.y + first.height);
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
});
