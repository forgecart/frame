import { expect, test, type Page } from "@playwright/test";

/** Opens a state of the part, on a page whose clock the test alone moves. */
async function open(page: Page, state: string) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
  await page.goto(`/parts/page-load/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
}

test("DFND-0048 a page that is read again before the first answer has come shows the second answer, also when the first one comes last", async ({
  page,
}) => {
  const shape = page.locator(".skeleton");
  await open(page, "read");
  await page.clock.runFor(149);
  await expect(shape).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(shape).toHaveCount(1);

  await page.clock.runFor(850);
  await page.getByRole("button", { name: "Read again" }).click();
  await expect(page.getByText("A read was dropped")).toBeVisible();
  await expect(shape).toHaveCount(1);
  await page.clock.runFor(1000);
  await expect(page.getByText("Answer 2")).toBeVisible();
  await expect(shape).toHaveCount(0);

  // The first answer comes four seconds after the start, and nobody waits for it any more.
  await page.clock.runFor(3000);
  await expect(page.getByText("A read was dropped")).toHaveCount(0);
  await expect(page.getByText("Answer")).toHaveText("Answer 2");
});

test("DFND-0049 a page that the server sent with its data shows it at once, without a grey shape and without reading it again", async ({
  page,
  request,
}) => {
  const sent = await request.get("/parts/page-load/sent-along");
  expect(await sent.text()).toContain("<p>Sent with the page</p>");
  const unsent = await (await request.get("/parts/page-load/read")).text();
  expect(unsent).toContain("Read again");
  expect(unsent).not.toContain("skeleton");

  const shape = page.locator(".skeleton");
  await open(page, "sent-along");
  await expect(page.getByText("Sent with the page")).toBeVisible();
  for (const ms of [150, 300, 4000]) {
    await page.clock.runFor(ms);
    await expect(shape).toHaveCount(0);
    await expect(page.getByText("Sent with the page")).toBeVisible();
  }

  // Only when it is asked to it reads, for the first time.
  await page.getByRole("button", { name: "Read again" }).click();
  await page.clock.runFor(150);
  await expect(shape).toHaveCount(1);
  await page.clock.runFor(3850);
  await expect(page.getByText("Answer 1")).toBeVisible();
});
