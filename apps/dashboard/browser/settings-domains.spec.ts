import { expect, test, type Page } from "@playwright/test";

/** Opens a state of the page, whose clock the test alone moves. */
async function open(page: Page, state: string) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
  await page.goto(`/parts/settings-domains/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
}

/** Opens a state that counts its readings, and waits for the first one to begin. */
async function openCounted(page: Page, state: string) {
  await open(page, state);
  const readings = page.getByTestId("domains-readings");
  await expect(readings).toHaveText("1");
  return readings;
}

const rowOf = (page: Page, address: string) =>
  page.getByTestId(`domain-${address}`);

const KEEP_ENTRY =
  "Leave the TXT entry where it is. Without it this address stops working.";

test("ODPG-0030 a row stands for each domain in the order of the engine, with the address, what it is for and how far it is", async ({
  page,
}) => {
  const rows = [
    ["shop.example.com", "Storefront", "live", "Live", "success"],
    [
      "admin.example.com",
      "Dashboard",
      "certifying",
      "Getting its certificate",
      "warning",
    ],
    [
      "www.example.com",
      "Storefront",
      "waiting",
      "Waiting for your entry",
      "warning",
    ],
    [
      "shop.example.org",
      "Dashboard",
      "elsewhere",
      "Leads somewhere else",
      "warning",
    ],
    [
      "team.example.org",
      "Dashboard",
      "taken",
      "Used by another store",
      "error",
    ],
  ];
  await open(page, "several");
  const items = page.getByTestId("settings-domains").getByRole("listitem");
  await expect(items).toHaveCount(rows.length);
  for (const [index, [address, use, step, words, tone]] of rows.entries()) {
    const row = items.nth(index);
    await expect(row).toHaveAttribute("data-testid", `domain-${address}`);
    await expect(row).toHaveAttribute("data-state", step);
    await expect(row.getByText(address, { exact: true }).first()).toBeVisible();
    await expect(row.getByText(use, { exact: true })).toBeVisible();
    const badge = row.locator(".badge");
    await expect(badge).toHaveText(words);
    await expect(badge).toHaveAttribute("data-tone", tone);
  }
});

test("ODPG-0031 a domain that waits shows its text, one that leads elsewhere its CNAME, and one at any other step no entry", async ({
  page,
}) => {
  await open(page, "several");
  for (const [address, type, name, value] of [
    [
      "www.example.com",
      "TXT",
      "_forgecart.www.example.com",
      "forgecart-shop=sample-1",
    ],
    ["shop.example.org", "CNAME", "shop.example.org", "names.example.net"],
  ]) {
    const row = rowOf(page, address);
    await expect(row.locator("code")).toHaveText([name, value]);
    for (const [legend, text] of [
      [`Name of the ${type} entry`, name],
      [`Value of the ${type} entry`, value],
    ])
      await expect(
        row.getByRole("group", { name: legend, exact: true }).locator("code"),
      ).toHaveText(text);
    await expect(row.getByText("Make these entries where you")).toHaveText(
      "Make these entries where you bought the domain. It can take some time until they arrive.",
    );
    await expect(row.getByText(KEEP_ENTRY, { exact: true })).toBeVisible();
  }
  for (const address of [
    "shop.example.com",
    "admin.example.com",
    "team.example.org",
  ]) {
    const row = rowOf(page, address);
    await expect(row).toBeVisible();
    await expect(row.locator("code")).toHaveCount(0);
    await expect(row.getByText(KEEP_ENTRY)).toHaveCount(0);
  }
});

test("ODPG-0032 each button copies exactly the value beside it and says Copied for 1.5 seconds", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "several");
  const copied = page.getByText("Copied", { exact: true });
  for (const [address, label, value] of [
    ["www.example.com", "Copy the value", "forgecart-shop=sample-1"],
    ["www.example.com", "Copy the name", "_forgecart.www.example.com"],
    ["shop.example.org", "Copy the value", "names.example.net"],
    ["shop.example.org", "Copy the name", "shop.example.org"],
  ]) {
    const button = rowOf(page, address).getByRole("button", { name: label });
    await button.click();
    await expect(copied).toHaveCount(1);
    // It stands in the box of the button that was pressed.
    await expect(button.locator("..").getByRole("status")).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      value,
    );
    await page.clock.runFor(1499);
    await expect(copied).toHaveCount(1);
    await page.clock.runFor(1);
    await expect(copied).toHaveCount(0);
  }
});

test("ODPG-0035 without a domain the empty state stands there, while the first reading runs the outline, and when it failed a second try", async ({
  page,
}) => {
  const card = page
    .locator("section.card")
    .filter({ hasText: "Connected domains" });
  const outline = page.getByTestId("page-skeleton");
  const failed = page.getByTestId("error-card");

  await openCounted(page, "none");
  await page.clock.runFor(1);
  await expect(card.getByTestId("empty-card")).toContainText(
    "No domains connected yet",
  );
  await expect(card.getByTestId("empty-card")).toContainText(
    "A connected domain appears here with its status and its controls.",
  );
  await expect(page.getByRole("listitem")).toHaveCount(0);

  await openCounted(page, "silent");
  await page.clock.runFor(149);
  await expect(outline).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(outline).toHaveCount(1);
  await expect(card).toHaveCount(0);

  const readings = await openCounted(page, "failed");
  await page.clock.runFor(1);
  await expect(failed).toContainText("Couldn't load your domains");
  await expect(failed).toContainText("Check your connection, then try again.");
  await expect(card).toHaveCount(0);
  await failed.getByRole("button", { name: "Try again" }).click();
  await expect(readings).toHaveText("2");
  await expect(failed).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(failed).toHaveCount(1);
  await page.clock.runFor(60_000);
  await expect(readings).toHaveText("2");
});

test("ODPG-0036 a domain that goes on is shown at the next reading, ten seconds later at most, and once it is live nothing is asked any more", async ({
  page,
}) => {
  const readings = await openCounted(page, "moving");
  const badge = rowOf(page, "admin.example.com").locator(".badge");
  // The first answer, then the second reading that follows it at once.
  await page.clock.runFor(1);
  await expect(badge).toHaveText("Waiting for your entry");
  await page.clock.runFor(1);
  await expect(readings).toHaveText("2");
  await expect(badge).toHaveText("Waiting for your entry");

  for (const [words, count] of [
    ["Leads somewhere else", "3"],
    ["Getting its certificate", "4"],
    ["Live", "5"],
  ]) {
    await page.clock.runFor(10_000);
    await expect(badge).toHaveText(words);
    await expect(readings).toHaveText(count);
  }
  await page.clock.runFor(60_000);
  await expect(readings).toHaveText("5");
  await expect(badge).toHaveText("Live");
});
