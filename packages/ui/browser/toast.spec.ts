import { expect, test, type Page } from "@playwright/test";

const KINDS = [
  { kind: "success", message: "Product saved", seconds: 3 },
  { kind: "error", message: "The product was not saved", seconds: 5 },
  { kind: "info", message: "A new version is ready", seconds: 3 },
  { kind: "warning", message: "Three products have no price", seconds: 4 },
] as const;

/** Stops the clock of the page, so that a message has its time from the test alone. */
async function stopClock(page: Page) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
}

/** Opens a state of the sheet and waits until its page has begun to count. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
}

test("DFND-0022 a message of each kind has its colour and its sign and goes away after its time, and its button takes it away at once and leaves the others", async ({
  page,
}) => {
  await stopClock(page);
  const colours = new Set<string>();
  const signs = new Set<string>();
  for (const { kind, message, seconds } of KINDS) {
    await open(page, `toast/${kind}`);
    const box = page.locator(".alert", { hasText: message });
    await expect(box).toBeVisible();
    const [colour, sign] = await box.evaluate((element) => [
      getComputedStyle(element).backgroundColor,
      getComputedStyle(element.children[0]).maskImage,
    ]);
    colours.add(colour);
    signs.add(sign);

    await page.clock.runFor(seconds * 1000 - 1);
    await expect(box).toBeVisible();
    await page.clock.runFor(1);
    await expect(box).toHaveCount(0);
  }
  expect(colours.size).toBe(4);
  expect(signs.size).toBe(4);

  // Each press shows the same message, the second one a second later.
  await open(page, "busy-button/rest");
  const boxes = page.locator(".alert", { hasText: "Product saved" });
  await page.getByRole("button", { name: "Save" }).click();
  await page.clock.runFor(1000);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(boxes).toHaveCount(2);
  await boxes.first().getByRole("button").click();
  await expect(boxes).toHaveCount(1);
  // The time of the first one is over, and the second one has a second left.
  await page.clock.runFor(2000);
  await expect(boxes).toHaveCount(1);
  await page.clock.runFor(1000);
  await expect(boxes).toHaveCount(0);
});

test("DFND-0023 two pages that one server draws at once do not show each other a message", async ({
  request,
}) => {
  const drawn = await Promise.all(
    Array.from({ length: 5 }, () => KINDS)
      .flat()
      .map(async ({ kind, message }) => {
        const answer = await request.get(`/parts/toast/${kind}`);
        const html = await answer.text();
        return {
          kind,
          message,
          shown: KINDS.filter((one) => html.includes(one.message)),
        };
      }),
  );
  for (const { kind, message, shown } of drawn) {
    expect(
      shown.map((one) => one.message),
      kind,
    ).toEqual([message]);
  }
});
