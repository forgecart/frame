import { expect, test, type Locator, type Page } from "@playwright/test";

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

/** Opens a state of one waiting domain that can be written to, with its list drawn. */
async function openWritable(page: Page, state: "connect" | "refused") {
  await openCounted(page, state);
  await page.clock.runFor(1);
  await expect(rowOf(page, "shop.example.com")).toBeVisible();
  return {
    box: page.getByRole("textbox", { name: "Web address" }),
    use: page.getByRole("combobox", { name: "Where it leads" }),
    connect: page
      .locator("section.card")
      .filter({ hasText: "Connect your domain" })
      .getByRole("button"),
    noAddress: page.getByText("A valid web address is required"),
    notice: page.getByTestId("domains-error"),
    rows: page.getByTestId("settings-domains").getByRole("listitem"),
    writes: page.getByTestId("domains-writes"),
    disconnect: rowOf(page, "shop.example.com").getByRole("button", {
      name: "Disconnect",
    }),
    question: page.getByRole("alertdialog", {
      name: "Disconnect shop.example.com?",
    }),
  };
}

/** Two presses before the page is drawn once more. */
const pressTwice = (button: Locator) =>
  button.evaluate((each: HTMLButtonElement) => {
    each.click();
    each.click();
  });

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return { top: box.y, foot: box.y + box.height, left: box.x };
}

/** The notice stands above every card and says why, without a second try. */
async function expectRefusal(page: Page, notice: Locator) {
  await expect(notice.locator("p")).toHaveText([
    "That didn't go through",
    "The server said no.",
  ]);
  await expect(notice.getByRole("button")).toHaveCount(0);
  const { foot } = await boxOf(notice);
  const card = await boxOf(page.locator("section.card").first());
  expect(foot).toBeLessThanOrEqual(card.top);
}

test("ODPG-0052 a domain is sent once as it was understood, with the use that was chosen, and its row is there from the answer", async ({
  page,
}) => {
  const { box, use, connect, notice, rows, writes } = await openWritable(
    page,
    "connect",
  );
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Connect your domain",
    "Connected domains",
  ]);
  await expect(box).toHaveAttribute("placeholder", "shop.example.com");
  await expect(use.getByRole("option")).toHaveText(["Dashboard", "Storefront"]);
  await expect(use).toHaveValue("dashboard");

  await box.fill("https://New.Example.com/cups");
  await use.selectOption("Storefront");
  await expect(connect).toHaveText("Connect");
  await pressTwice(connect);
  await expect(connect).toHaveText("Connecting…");
  await expect(connect).toBeDisabled();
  await expect(rows).toHaveCount(1);

  await page.clock.runFor(1);
  await expect(rows).toHaveCount(2);
  const row = rows.nth(1);
  await expect(row).toHaveAttribute("data-testid", "domain-new.example.com");
  await expect(row.getByText("new.example.com", { exact: true })).toBeVisible();
  await expect(row.getByText("Storefront", { exact: true })).toBeVisible();
  await expect(row.locator(".badge")).toHaveText("Waiting for your entry");
  await expect(row.locator("code").first()).toHaveText(
    "_forgecart.new.example.com",
  );
  await expect(box).toHaveValue("");
  await expect(use).toHaveValue("storefront");
  await expect(connect).toHaveText("Connect");
  // The answer to a second call would have come by now.
  await page.clock.runFor(100);
  await expect(writes).toHaveText("1 connected, 0 disconnected");
  await expect(rows).toHaveCount(2);
  await expect(notice).toHaveCount(0);
});

test("words typed while a domain is being connected stay for the next one", async ({
  page,
}) => {
  const { box, connect, rows } = await openWritable(page, "connect");
  await box.fill("new.example.com");
  await connect.click();
  await box.fill("next.example.com");
  await page.clock.runFor(1);
  await expect(rows).toHaveCount(2);
  await expect(box).toHaveValue("next.example.com");
});

test("ODPG-0053 what is no web address is told below the box and not sent", async ({
  page,
}) => {
  const { box, use, connect, noAddress, writes } = await openWritable(
    page,
    "connect",
  );
  await expect(connect).toBeDisabled();

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await box.fill("mira@shop.example");
    await connect.click();
    await expect(noAddress).toBeVisible();
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await expect(box).toHaveValue("mira@shop.example");
    const sentence = await boxOf(noAddress);
    const typed = await boxOf(box);
    expect(sentence.top).toBeGreaterThanOrEqual(typed.foot);
    expect(sentence.left).toBe(typed.left);
    // In a narrow column nothing stands between the two.
    if (width === 390)
      expect(sentence.foot).toBeLessThanOrEqual((await boxOf(use)).top);

    await box.press("End");
    await box.pressSequentially("s");
    await expect(noAddress).toHaveCount(0);
    await expect(box).not.toHaveAttribute("aria-invalid");
  }
  await page.clock.runFor(100);
  await expect(writes).toHaveText("0 connected, 0 disconnected");
  await box.fill("");
  await expect(connect).toBeDisabled();
});

test("ODPG-0054 a refusal is told above the cards, and what was typed stays", async ({
  page,
}) => {
  const { box, connect, notice, rows, writes } = await openWritable(
    page,
    "refused",
  );
  await box.fill("new.example.com");
  await connect.click();
  await page.clock.runFor(1);
  await expectRefusal(page, notice);
  await expect(box).toHaveValue("new.example.com");
  await expect(rows).toHaveCount(1);
  await expect(writes).toHaveText("0 connected, 0 disconnected");
  await expect(connect).toHaveText("Connect");
  await expect(connect).toBeEnabled();

  // The next press takes the notice away, and its own answer brings one again.
  await connect.click();
  await expect(connect).toHaveText("Connecting…");
  await expect(notice).toHaveCount(0);
  await page.clock.runFor(1);
  await expectRefusal(page, notice);
  // So does a press that sends nothing.
  await box.fill("localhost");
  await connect.click();
  await expect(notice).toHaveCount(0);
});

test("ODPG-0057 a domain goes after one question, and a no sends nothing", async ({
  page,
}) => {
  const { disconnect, question, rows, writes } = await openWritable(
    page,
    "connect",
  );
  const cancel = question.getByRole("button", { name: "Cancel" });
  for (const no of [
    () => cancel.click(),
    () => page.keyboard.press("Escape"),
    () => page.locator(".modal-backdrop").click({ position: { x: 5, y: 5 } }),
  ]) {
    await disconnect.click();
    await expect(question).toContainText(
      "It stops working at once. You can add it again.",
    );
    await expect(cancel).toBeFocused();
    await no();
    await expect(question).toHaveCount(0);
  }
  await page.clock.runFor(100);
  await expect(writes).toHaveText("0 connected, 0 disconnected");
  await expect(rows).toHaveCount(1);

  await disconnect.click();
  const yes = question.getByTestId("confirm-modal-confirm");
  await expect(yes).toHaveText("Disconnect");
  await pressTwice(yes);
  await expect(yes).toHaveText("Disconnecting…");
  await expect(cancel).toBeDisabled();
  await page.clock.runFor(1);
  await expect(question).toHaveCount(0);
  await expect(rows).toHaveCount(0);
  await expect(
    page
      .locator("section.card")
      .filter({ hasText: "Connected domains" })
      .getByTestId("empty-card"),
  ).toContainText("No domains connected yet");
  await page.clock.runFor(100);
  await expect(writes).toHaveText("0 connected, 1 disconnected");
});

test("ODPG-0058 a refusal to disconnect is told above the cards, and the domain stays in the list", async ({
  page,
}) => {
  const { disconnect, question, notice } = await openWritable(page, "refused");
  await disconnect.click();
  await question.getByTestId("confirm-modal-confirm").click();
  await expect(question).toBeVisible();
  await page.clock.runFor(1);
  await expect(question).toHaveCount(0);
  await expectRefusal(page, notice);
  await expect(rowOf(page, "shop.example.com")).toBeVisible();
});
