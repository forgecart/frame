import { expect, test, type Locator, type Page } from "@playwright/test";

/** Opens a state of the sheet, and gives the part, the box its pieces stand in and the box around its table. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/stream-prose/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const part = page.getByTestId("stream-prose");
  return {
    part,
    pieces: part.locator("> div > *"),
    box: part.locator("div:has(> table)"),
  };
}

const WINDOWS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

/** How far the words of a cell stand from the left and from the right end of the room it has for them, and on how many lines. */
const wordsIn = (cell: Locator) =>
  cell.evaluate((element) => {
    const { left, right } = element.getBoundingClientRect();
    const { paddingLeft, paddingRight } = getComputedStyle(element);
    const words = document.createRange();
    words.selectNodeContents(element);
    const box = words.getBoundingClientRect();
    // A break has a box of its own, without a width.
    const lines = [...words.getClientRects()].filter(({ width }) => width > 0);
    return {
      fromLeft: box.left - left - Number.parseFloat(paddingLeft),
      fromRight: right - Number.parseFloat(paddingRight) - box.right,
      lines: new Set(lines.map(({ top }) => top)).size,
    };
  });

/** How deep the box around a table fades at its start and at its end. */
const fadesOf = (box: Locator) =>
  box.evaluate((element) => {
    const style = getComputedStyle(element);
    return ["start", "end"].map((end) =>
      style.getPropertyValue(`--fc-stream-prose-fade-${end}`),
    );
  });

test("CPNL-0108 a task is a sign that says Done or To do and no field, and every link opens in a new tab", async ({
  page,
}) => {
  const { part } = await open(page, "everything");
  const signs = part.getByRole("img");
  await expect(signs).toHaveCount(2);
  await expect(signs.first()).toHaveAccessibleName("Done");
  await expect(signs.last()).toHaveAccessibleName("To do");
  const tasks = part
    .getByRole("listitem")
    .filter({ has: page.getByRole("img") });
  await expect(tasks).toHaveText(["Make the title larger", "Add our address"]);
  await expect(page.locator("input")).toHaveCount(0);

  await expect(part.getByRole("link")).toHaveCount(2);
  for (const [name, address] of [
    ["the page Home", "/dashboard"],
    ["an example", "https://shop.example/"],
  ]) {
    const link = part.getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", address);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
});

test("CPNL-0109 a wide table scrolls in its own box, and its columns and the lines of a cell stay", async ({
  page,
}) => {
  for (const size of WINDOWS) {
    await page.setViewportSize(size);
    const { part, box } = await open(page, "long-table");
    const around = await part.boundingBox();
    expect(around?.width).toBe(size.width - 48);
    expect((await box.boundingBox())?.width).toBe(around?.width);
    // Each is pushed sideways as far as it goes.
    const moved = await box.evaluate((element) => {
      const { scrollingElement } = document;
      element.scrollTo({ left: 10_000, behavior: "instant" });
      scrollingElement?.scrollTo({ left: 10_000, behavior: "instant" });
      return [element.scrollLeft, scrollingElement?.scrollLeft];
    });
    expect(moved[0]).toBeGreaterThan(100);
    expect(moved[1]).toBe(0);
  }

  for (const size of WINDOWS) {
    await page.setViewportSize(size);
    const { box } = await open(page, "everything");
    const rows = box.getByRole("row");
    await expect(rows).toHaveCount(4);
    const cells = rows.nth(1).getByRole("cell");
    const [left, center, right] = [
      await wordsIn(cells.nth(0)),
      await wordsIn(cells.nth(1)),
      await wordsIn(cells.nth(2)),
    ];
    expect(left.fromLeft).toBeCloseTo(0, 0);
    expect(left.fromRight).toBeGreaterThan(5);
    expect(center.fromLeft).toBeCloseTo(center.fromRight, 0);
    expect(center.fromLeft).toBeGreaterThan(5);
    expect(right.fromRight).toBeCloseTo(0, 0);
    expect(right.fromLeft).toBeGreaterThan(5);

    expect(center.lines).toBe(1);
    const broken = box.getByRole("cell").filter({ has: page.locator("br") });
    await expect(broken).toHaveCount(1);
    expect((await wordsIn(broken)).lines).toBe(2);
    const heights = [
      (await cells.nth(1).boundingBox())?.height,
      (await broken.boundingBox())?.height,
    ];
    // A line of a table is 20 px high.
    expect(heights[1]).toBe((heights[0] ?? 0) + 20);
  }
});

test("each piece is drawn with its own element", async ({ page }) => {
  const { part, pieces } = await open(page, "everything");
  const names = await pieces.evaluateAll((elements) =>
    elements.map(({ tagName }) => tagName),
  );
  expect(names.join(" ")).toBe("H2 P UL OL UL BLOCKQUOTE DIV PRE HR P");
  await expect(part.locator("ol")).toHaveAttribute("start", "3");
  await expect(part.locator("pre > code")).toHaveClass("language-css");
  for (const [name, words] of [
    ["strong", "larger title"],
    ["em", "softer"],
    ["del", "two buttons"],
    ["p > code", "--button"],
    ["ul ul > li:first-child", "its colour"],
    ["blockquote > p", "Nobody sees the page before you publish it."],
  ])
    await expect(part.locator(name), name).toHaveText(words);
});

test("words that look like HTML or like a format are shown as they are", async ({
  page,
}) => {
  const pictures: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") pictures.push(request.url());
  });
  const { part } = await open(page, "as-text");
  await page.waitForLoadState("networkidle");

  const words = '<b>bold</b> <img src="/none.png"> &amp; **stars**';
  const places = part.locator(
    "p:not(:has(*)), p > code, pre > code, td, p > a",
  );
  // `toHaveText` would let another number of blanks pass.
  expect(await places.allTextContents()).toEqual(Array(5).fill(words));
  await expect(part.locator("b, img, strong")).toHaveCount(0);
  expect(pictures).toEqual([]);
});

test("CPNL-0164 what an answer holds runs nothing and asks nobody", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  const { part, pieces } = await open(page, "read");
  await page.waitForLoadState("networkidle");

  // `toHaveText` would let another number of blanks pass.
  expect(await pieces.allTextContents()).toEqual([
    "A script <script>window.ran = true</script> in a line.",
    '<img src="/none.png" onerror="window.ran = true">',
    "A picture: x",
    "A link: to a script",
  ]);
  await expect(part.locator("script, img")).toHaveCount(0);
  await expect(part.locator("a")).toHaveCount(1);
  await expect(part.locator("a")).toHaveAttribute("href", "/seen.png");
  expect(await page.evaluate(() => "ran" in window)).toBe(false);
  expect(asked).toContain("/parts/stream-prose/read");
  expect(asked).not.toContain("/seen.png");
  expect(asked).not.toContain("/none.png");
});

test("an end of a wide table fades while there are columns past it", async ({
  page,
}) => {
  const { box } = await open(page, "long-table");
  await expect(box).toHaveCSS("mask-image", /linear-gradient\(/);
  await expect.poll(() => fadesOf(box)).toEqual(["0px", "24px"]);
  await box.evaluate((element) =>
    element.scrollTo({ left: element.scrollWidth / 4, behavior: "instant" }),
  );
  await expect.poll(() => fadesOf(box)).toEqual(["24px", "24px"]);
  await box.evaluate((element) =>
    element.scrollTo({ left: 10_000, behavior: "instant" }),
  );
  await expect.poll(() => fadesOf(box)).toEqual(["24px", "0px"]);
});
