import { expect, test, type Locator, type Page } from "@playwright/test";

const FIRST = "Picture 1 of 2";
const SECOND = "Picture 2 of 2";

/** Opens a state of the sheet, once its page can be used, with what a person meets there. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/chat-attachment-strip/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const strip = page.getByTestId("chat-attachment-strip");
  return {
    strip,
    image: strip.getByRole("img"),
    removed: strip.getByTestId("chat-attachment-removed"),
    /** The boxes of the pictures that are not there yet. */
    box: strip.locator("> span:not([data-testid])"),
    asked: page.getByTestId("asked"),
    ended: page.getByTestId("ended"),
    press: (name: string) =>
      page.getByRole("button", { name, exact: true }).click(),
  };
}

/** Opens the state whose pictures are read, and scrolls to them. */
async function openInSight(page: Page) {
  const parts = await open(page, "tried");
  await parts.strip.scrollIntoViewIfNeeded();
  await expect(parts.asked).toHaveText("first, second");
  return parts;
}

const sizeOf = (part: Locator) =>
  part.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });

/** The address that an image shows. */
const addressOf = (image: Locator) =>
  image.evaluate((element: HTMLImageElement) => element.src);

/** Whether the page can read what stands at an address. */
const canRead = (page: Page, address: string) =>
  page.evaluate(
    (wanted) =>
      fetch(wanted).then(
        () => true,
        () => false,
      ),
    address,
  );

test("CPNL-0281 the pictures of a message stand small in their order, and a press opens the whole one", async ({
  page,
  context,
}) => {
  const { image } = await open(page, "two");
  await expect(image).toHaveCount(2);
  await expect(image.nth(0)).toHaveAccessibleName(FIRST);
  await expect(image.nth(1)).toHaveAccessibleName(SECOND);
  // 160 x 120 and 120 x 160, each drawn 96 px high.
  await expect
    .poll(() => sizeOf(image.nth(0)))
    .toEqual({
      width: 128,
      height: 96,
    });
  await expect
    .poll(() => sizeOf(image.nth(1)))
    .toEqual({
      width: 72,
      height: 96,
    });

  const opened = context.waitForEvent("page");
  await image.nth(0).click();
  const whole = await opened;
  await expect(whole).toHaveURL(/^blob:/);
  await expect
    .poll(async () => (await sizeOf(whole.locator("img"))).width)
    .toBe(160);
});

test("a picture is read once, when it comes into sight", async ({ page }) => {
  const { strip, image, box, asked, press } = await open(page, "tried");
  await expect(box).toHaveCount(2);
  await expect(strip).not.toBeInViewport();
  await expect(asked).toBeEmpty();

  await strip.scrollIntoViewIfNeeded();
  await expect(asked).toHaveText("first, second");
  await press("Answer");
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAccessibleName(FIRST);
  await expect(box).toHaveCount(1);
  expect(await sizeOf(box)).toEqual({ width: 96, height: 96 });

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(strip).not.toBeInViewport();
  await strip.scrollIntoViewIfNeeded();
  await press("Answer");
  await expect(image).toHaveCount(2);
  await expect(asked).toHaveText("first, second");
});

test("CPNL-0282 what is no picture is never shown as one", async ({ page }) => {
  const { strip, removed, press } = await openInSight(page);
  await press("Answer with an SVG");
  await expect(removed).toHaveText([FIRST]);
  await press("Answer with a broken one");
  await expect(removed).toHaveText([FIRST, SECOND]);
  await expect(strip.locator("img")).toHaveCount(0);
  await expect(page.locator("a[href^='blob:']")).toHaveCount(0);
});

test("the memory of a picture is given back when its message goes", async ({
  page,
}) => {
  const { strip, image, ended, press } = await openInSight(page);
  await press("Answer");
  await expect(image).toHaveCount(1);
  const address = await addressOf(image);
  expect(await canRead(page, address)).toBe(true);
  await expect(ended).toBeEmpty();

  await press("Take away");
  await expect(strip).toHaveCount(0);
  await expect(ended).toContainText("second");
  expect(await canRead(page, address)).toBe(false);
});
