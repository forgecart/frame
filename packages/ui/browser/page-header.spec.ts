import { expect, test, type Locator, type Page } from "@playwright/test";

/** Opens a state of the sheet, once its page can be used, on a clock that the test alone moves. */
async function open(page: Page, state: string) {
  const now = Date.parse("2026-06-01T12:00:00Z");
  await page.clock.install({ time: now - 60_000 });
  await page.clock.pauseAt(now);
  await page.goto(`/parts/page-header/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    head: page.getByTestId("page-header"),
    title: page.getByTestId("page-header-title"),
    crumbs: page.getByTestId("page-header-crumbs"),
    status: page.getByTestId("page-header-status"),
    meta: page.getByTestId("page-header-meta"),
    actions: page.getByTestId("page-header-actions"),
    tabs: page.getByTestId("page-header-tabs"),
    shapes: page.getByTestId("page-header-skeleton").locator(".skeleton"),
    /** Ends the loading of a state that can, or begins it again. */
    loadOrStop: () =>
      page.getByRole("button", { name: "Load or stop" }).click(),
  };
}

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return box;
}

const sizesOf = (shapes: Locator) =>
  shapes.evaluateAll((elements) =>
    elements.map((element) => {
      const { width, height } = element.getBoundingClientRect();
      return [width, height];
    }),
  );

/** Presses a button and sees that it called its function once. */
async function press(page: Page, name: string) {
  const message = page.getByText(`${name} was pressed`);
  await expect(page.getByRole("button", { name, exact: true })).toHaveCount(1);
  await page.getByRole("button", { name, exact: true }).click();
  await expect(message).toHaveCount(1);
  await page.clock.runFor(3000);
  await expect(message).toHaveCount(0);
}

const PILLS = [
  [88, 32],
  [112, 32],
];

test("DFND-0067 the ids `page-header`, `page-header-title` and `page-header-actions` stand on today's elements, and the head is a `header`", async ({
  page,
}) => {
  const { head, title, actions } = await open(page, "all-slots");
  await expect(head).toHaveClass("mb-6 flex flex-col gap-2");
  await expect(head).not.toHaveAttribute("aria-busy");
  const tags = await Promise.all(
    [head, title, actions].map((part) => part.evaluate((e) => e.tagName)),
  );
  expect(tags).toEqual(["HEADER", "H1", "DIV"]);
  await expect(title).toHaveText("Blue cup");
  await expect(page.getByTestId("page-header-count")).toHaveText("1,284");
  await expect(actions).toHaveClass(
    "flex max-w-full shrink-0 flex-wrap items-center gap-2",
  );
  await expect(actions).toHaveAttribute("data-stream-bar-actions", "");
  await expect(actions.getByRole("button")).toHaveText(["Preview", "Save"]);
});

test("DFND-0066 the status stands in the line of the title", async ({
  page,
}) => {
  const { title, status } = await open(page, "all-slots");
  await expect(status).toHaveClass("contents");
  const pill = await boxOf(status.getByText("Active"));
  const line = await boxOf(title);
  expect(pill.x).toBeGreaterThan(line.x + line.width);
  expect(pill.y + pill.height / 2).toBeCloseTo(line.y + line.height / 2, 0);
});

test("DFND-0063 while loading there is no heading and no status, but shapes of their size, and a screen reader hears that it is busy", async ({
  page,
}) => {
  const { head, title, status, shapes, loadOrStop } = await open(
    page,
    "stops-loading",
  );
  await expect(head).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("heading")).toHaveCount(0);
  await expect(title).toHaveCount(0);
  await expect(status).toHaveCount(0);
  // The title and its status, the second line, the facts.
  expect(await sizesOf(shapes)).toEqual([
    [224, 28],
    [40, 20],
    [320, 14],
    [192, 12],
  ]);
  await loadOrStop();
  await expect(head).not.toHaveAttribute("aria-busy");
  await expect(shapes).toHaveCount(0);
});

test("DFND-0068 the path stays while the page loads, and two pills hold the place of the buttons", async ({
  page,
}) => {
  const { crumbs, actions, loadOrStop } = await open(page, "stops-loading");
  async function expectPath() {
    await expect(crumbs).toHaveAccessibleName("Breadcrumb");
    await expect(crumbs.getByRole("link")).toHaveText(["Products"]);
    await expect(crumbs.getByRole("link")).toHaveAttribute(
      "href",
      "/dashboard/products",
    );
    await expect(crumbs.locator("[aria-current=page]")).toHaveText("Blue cup");
    await expect(page.getByTestId("page-header-back")).toHaveText(
      "Back to products",
    );
  }
  await expectPath();
  expect(await sizesOf(actions.locator(".skeleton"))).toEqual(PILLS);
  await expect(actions.getByRole("button")).toHaveCount(0);
  // Grey shapes are no buttons to take away.
  await expect(actions).not.toHaveAttribute("data-stream-bar-actions");
  await loadOrStop();
  await expect(actions.getByRole("button")).toHaveCount(2);
  await expectPath();
});

test("DFND-0061 after loading the buttons stand where the two pills stood", async ({
  page,
}) => {
  const { actions, loadOrStop } = await open(page, "stops-loading");
  await expect(actions.locator(".skeleton")).toHaveCount(2);
  const before = await boxOf(actions);
  await actions.evaluate((element) => {
    element.dataset.held = "pills";
  });
  await loadOrStop();
  await expect(actions.getByRole("button")).toHaveText(["Preview", "Save"]);
  await expect(actions).toHaveAttribute("data-held", "pills");
  await expect(actions).toHaveAttribute("data-stream-bar-actions", "");
  await expect(actions.locator(".skeleton")).toHaveCount(0);
  const after = await boxOf(actions);
  expect(after).toMatchObject({ y: before.y, height: before.height });
  expect(after.x + after.width).toBeCloseTo(before.x + before.width, 1);
  await press(page, "Preview");
  await press(page, "Save");
});

test("DFND-0062 after loading the title and the status stand there again", async ({
  page,
}) => {
  const { title, status, loadOrStop } = await open(page, "stops-loading");
  for (const times of ["the first time", "the second time"]) {
    await expect(title, times).toHaveCount(0);
    await loadOrStop();
    await expect(title, times).toHaveText("Blue cup");
    await expect(status.getByText("Active"), times).toBeVisible();
    await loadOrStop();
  }
});

test("DFND-0064 the line of facts goes while loading and comes back, and the second line has a row of its own", async ({
  page,
}) => {
  const { title, meta, loadOrStop } = await open(page, "stops-loading");
  const second = page.getByText("A cup of blue clay.");
  await expect(meta).toHaveCount(0);
  await expect(second).toHaveCount(0);
  await loadOrStop();
  const [titleBox, secondBox, metaBox] = [
    await boxOf(title),
    await boxOf(second),
    await boxOf(meta),
  ];
  expect(secondBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
  expect(metaBox.y).toBeGreaterThanOrEqual(secondBox.y + secondBox.height);
  await loadOrStop();
  await expect(meta).toHaveCount(0);
  await expect(second).toHaveCount(0);
});

test("DFND-0065 each fact has its label and its value, an id in the typeface for codes, and without facts there is no line", async ({
  page,
}) => {
  const { meta } = await open(page, "all-slots");
  const facts = meta.locator("> span");
  await expect(facts).toHaveCount(2);
  const typefaceOf = (text: string) =>
    meta
      .getByText(text, { exact: true })
      .evaluate((element) => getComputedStyle(element).fontFamily);
  await expect(facts.first().locator("span")).toHaveText([
    "Product id",
    "product-27",
  ]);
  await expect(facts.last().locator("span")).toHaveText(["Changed", "3m ago"]);
  expect(await typefaceOf("product-27")).toContain("monospace");
  for (const text of ["Product id", "Changed", "3m ago"])
    expect(await typefaceOf(text), text).not.toContain("monospace");

  const without = await open(page, "page");
  await expect(without.title).toBeVisible();
  await expect(without.meta).toHaveCount(0);
});

test("DFND-0059 title and buttons stand in one row that breaks by its own width", async ({
  page,
}) => {
  const { title, actions } = await open(page, "page");
  const inBoxOf = (width: number) =>
    page.locator(".min-h-screen").evaluate((sheet, pixels) => {
      sheet.style.width = `${pixels}px`;
    }, width);

  await page.setViewportSize({ width: 1440, height: 900 });
  const row = await boxOf(actions.locator(".."));
  const beside = await boxOf(actions);
  expect(beside.y).toBe((await boxOf(title)).y);
  expect(beside.x + beside.width).toBeCloseTo(row.x + row.width, 1);

  // A narrow head in the same wide window.
  await inBoxOf(440);
  const second = await boxOf(page.getByText("Everything your store sells."));
  const below = await boxOf(actions);
  expect(below.y).toBe(second.y + second.height + 12);
  expect(below.x).toBe((await boxOf(title)).x);

  // And a wide head in a narrow window.
  await page.setViewportSize({ width: 390, height: 844 });
  await inBoxOf(900);
  expect((await boxOf(actions)).y).toBe((await boxOf(title)).y);
});

test("DFND-0058 without tabs there is no line for them", async ({ page }) => {
  const { head, tabs } = await open(page, "page");
  await expect(head).toBeVisible();
  await expect(tabs).toHaveCount(0);
  await expect(head.locator("> *")).toHaveCount(1);
});

test("DFND-0060 the tabs are the last row, below the title and the buttons", async ({
  page,
}) => {
  const { head, title, actions, tabs } = await open(page, "all-slots");
  await expect(head.locator("> *").last()).toHaveAttribute(
    "data-testid",
    "page-header-tabs",
  );
  await expect(tabs.getByRole("tab")).toHaveText(["Details", "Prices"]);
  const { y } = await boxOf(tabs);
  for (const part of [title, actions]) {
    const box = await boxOf(part);
    expect(y).toBeGreaterThanOrEqual(box.y + box.height);
  }
});

test("DFND-0069 without a level the title is an `h1`", async ({ page }) => {
  await open(page, "page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Products");
  await expect(page.getByRole("heading")).toHaveCount(1);
});

test("DFND-0070 as a section the title is an h2 in the smaller type, and there is no h1", async ({
  page,
}) => {
  const { title } = await open(page, "section");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Team");
  await expect(title).toHaveClass("text-lg font-semibold");
  await expect(page.getByRole("heading")).toHaveCount(1);
});

test("DFND-0071 a section has path, status and buttons in the same places", async ({
  page,
}) => {
  const placesIn = async (state: string) => {
    const { crumbs, title, status, actions } = await open(page, state);
    const line = await boxOf(title);
    const pill = await boxOf(status.getByText("Active"));
    await expect(crumbs.locator("[aria-current=page]")).toHaveText("Blue cup");
    expect(pill.x).toBeGreaterThan(line.x + line.width);
    expect(pill.y + pill.height / 2).toBeCloseTo(line.y + line.height / 2, 0);
    return {
      crumbs: await boxOf(crumbs),
      title: { x: line.x, y: line.y },
      actions: await boxOf(actions),
    };
  };
  expect(await placesIn("all-slots-section")).toEqual(
    await placesIn("all-slots"),
  );
});

test("DFND-0072 the grey shape for the title of a section is 20 px high", async ({
  page,
}) => {
  const { shapes } = await open(page, "stops-loading-section");
  expect((await sizesOf(shapes))[0]).toEqual([224, 20]);
  await expect(page.getByRole("heading")).toHaveCount(0);
});

test("DFND-0073 the buttons of a head are moved away, change, come back and go with the head, without an error and none twice", async ({
  page,
}) => {
  const faults: string[] = [];
  page.on("pageerror", (fault) => faults.push(fault.message));
  page.on("console", (line) => {
    if (line.type() === "error") faults.push(line.text());
  });
  const { head, title, status, actions, loadOrStop } = await open(
    page,
    "moved",
  );
  const seat = page.getByTestId("seat");
  const rest = page.locator("[data-stream-bar-actions-rest]");
  const control = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const home = await boxOf(actions);

  await control("Move them");
  await expect(seat.getByRole("button")).toHaveText(["Save"]);
  await expect(head.getByRole("button")).toHaveCount(0);
  // The head keeps their place.
  expect(await rest.boundingBox()).toEqual(home);
  await press(page, "Save");

  // Away from it they change, load and come again, and so does what stands in the line of the title.
  await control("Change them");
  await expect(seat.getByRole("button")).toHaveText(["Archive", "Publish"]);
  await expect(status).toHaveText("Draft");
  await press(page, "Archive");
  await press(page, "Publish");
  await loadOrStop();
  await expect(seat.locator(".skeleton")).toHaveCount(2);
  await expect(title).toHaveCount(0);
  await loadOrStop();
  await expect(seat.getByRole("button")).toHaveText(["Archive", "Publish"]);

  await control("Bring them back");
  await expect(seat.locator("*")).toHaveCount(0);
  await expect(rest).toHaveCount(0);
  await expect(head.getByRole("button")).toHaveText(["Archive", "Publish"]);
  await press(page, "Archive");
  await press(page, "Publish");
  await control("Change them");
  await expect(head.getByRole("button")).toHaveText(["Save"]);

  // The head goes while they are away, and takes them along.
  await control("Move them");
  await expect(seat.getByRole("button")).toHaveText(["Save"]);
  await control("Head away or back");
  await expect(head).toHaveCount(0);
  await expect(seat.locator("*")).toHaveCount(0);
  await expect(rest).toHaveCount(0);
  await expect(actions).toHaveCount(0);

  // One that comes after it has buttons of its own.
  await control("Head away or back");
  await expect(head.getByRole("button")).toHaveText(["Save"]);
  await control("Move them");
  await expect(seat.getByRole("button")).toHaveText(["Save"]);
  await press(page, "Save");
  expect(faults).toEqual([]);
});

test("a link keeps its query, a route in pieces is one address, and a page of the path without a route is no link", async ({
  page,
}) => {
  const { crumbs } = await open(page, "links");
  const back = page.getByTestId("back-to-shelf");
  await expect(back).toHaveText("Back to the shelf");
  await expect(back).toHaveAttribute(
    "href",
    "/dashboard/shelves/top%20%2F%20left/cups?tab=blue+%26+red&page=2",
  );
  await expect(crumbs.locator("li")).toHaveText([
    "Commerce",
    "Products",
    "Blue cup",
  ]);
  // The last one is this page, whatever route it has.
  await expect(crumbs.getByRole("link")).toHaveCount(1);
  await expect(crumbs.getByRole("link")).toHaveAttribute(
    "href",
    "/dashboard/products?tab=drafts",
  );
});

test("a compact head has the path, the title and the status in one line and the facts in one below it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { head, crumbs, title, status, meta, actions } = await open(
    page,
    "compact",
  );
  await expect(head.locator("..")).toHaveClass("contents");
  // The title ends the path, so each page in it is one above.
  await expect(crumbs.getByRole("link")).toHaveAttribute(
    "href",
    "/dashboard/pages",
  );
  await expect(crumbs.locator("[aria-current]")).toHaveCount(0);
  await expect(title).toHaveAttribute("title", "Summer sale");
  await expect(meta).toHaveText("Page id page-27·Saved 3m ago");

  const parts = [
    crumbs,
    title,
    status.getByText("Draft"),
    actions.getByRole("button"),
  ];
  const boxes = await Promise.all(parts.map(boxOf));
  const middles = boxes.map(({ y, height }) => y + height / 2);
  for (const [index, { x }] of boxes.entries()) {
    if (index === 0) continue;
    const before = boxes[index - 1];
    expect(x).toBeGreaterThan(before.x + before.width);
    expect(Math.abs(middles[index] - middles[0])).toBeLessThan(2);
  }
  const line = await boxOf(title);
  expect((await boxOf(meta)).y).toBeGreaterThanOrEqual(line.y + line.height);
});

test("a compact head has no way back and no second line, and a grey line for its facts while it loads", async ({
  page,
}) => {
  const { head, shapes, actions, loadOrStop } = await open(
    page,
    "stops-loading-compact",
  );
  expect(await sizesOf(shapes)).toEqual([[224, 28]]);
  expect(await sizesOf(actions.locator(".skeleton"))).toEqual(PILLS);
  expect(await sizesOf(head.locator("> div > .skeleton"))).toEqual([[320, 12]]);
  await loadOrStop();
  await expect(head.locator(".skeleton")).toHaveCount(0);
  await expect(page.getByTestId("page-header-back")).toHaveCount(0);
  await expect(page.getByText("A cup of blue clay.")).toHaveCount(0);
});
