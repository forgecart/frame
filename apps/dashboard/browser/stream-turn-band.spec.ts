import { expect, test, type Locator, type Page } from "@playwright/test";

/** Opens a state of the sheet, once its page can be used, with what a person meets on it. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/stream-turn-band/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  const column = page.locator("#layout-content");
  const row = page.getByTestId("stream-turn-pill-row");
  await expect(row.first()).toBeAttached();
  return {
    column,
    row,
    head: page.getByTestId("page-header"),
    heading: page.getByTestId("page-header-title"),
    bar: page.getByTestId("stream-turn-bar"),
    pill: page.getByTestId("stream-turn-pill"),
    name: page.getByTestId("stream-turn-pill-title"),
    seat: page.getByTestId("stream-turn-seat"),
    scrollTo: (top: number) =>
      column.evaluate((element, pixels) => {
        element.scrollTo({ top: pixels, behavior: "instant" });
      }, top),
  };
}

/**
 * Waits until the bar has come and stands still. To press what is still sliding in, the test's
 * browser would scroll the column to it, back to the top, and the bar would go again.
 */
async function expectToStand(row: Locator) {
  await expect(row).toHaveAttribute("data-stream-turn-pill", "on");
  await row.evaluate((element) =>
    Promise.allSettled(
      element.getAnimations({ subtree: true }).map(({ finished }) => finished),
    ),
  );
}

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return box;
}

/** The motions the seat of the buttons names, in their order. */
async function motionsOf(seat: Locator) {
  const names = await seat.evaluate(
    (element) => getComputedStyle(element).animationName,
  );
  return names.split(", ");
}

/**
 * Whether the page has a motion of exactly this name. A name without one is no fault to the
 * browser: it moves nothing, and nothing says so.
 */
function hasMotion(page: Page, name: string) {
  return page.evaluate((wanted) => {
    const isIn = (rules: CSSRuleList): boolean =>
      [...rules].some((rule) =>
        rule instanceof CSSKeyframesRule
          ? rule.name === wanted
          : "cssRules" in rule && isIn(rule.cssRules as CSSRuleList),
      );
    return [...document.styleSheets].some((sheet) => isIn(sheet.cssRules));
  }, name);
}

/** What the browser has to complain about from now on. */
function faultsOf(page: Page) {
  const faults: string[] = [];
  page.on("pageerror", (fault) => faults.push(fault.message));
  page.on("console", (line) => {
    if (line.type() === "error") faults.push(line.text());
  });
  return faults;
}

test("DFRM-0040 the bar comes when the head of the page has left the column at the top and goes when it is back; a press on the title leads there", async ({
  page,
}) => {
  const { column, row, heading, bar, pill, name, scrollTo } = await open(
    page,
    "tried",
  );
  await expect(bar).toBeHidden();
  await expect(pill).toBeHidden();

  // Every stop of the keyboard, once round the page: none is in the bar.
  const stops: string[] = [];
  for (let press = 0; press < 5; press += 1) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => document.activeElement?.textContent ?? ""),
    );
  }
  expect(stops.slice(0, 4)).toEqual([
    "Goods",
    "Preview",
    "Save",
    "Take the page away",
  ]);
  await expect(pill.locator(":focus")).toHaveCount(0);

  // A part of the title is still in sight.
  const line = await boxOf(heading);
  await scrollTo(line.y + line.height / 2);
  await expect(heading).toBeInViewport();
  await expect(bar).toBeHidden();

  await scrollTo(line.y + line.height + 1);
  await expect(bar).toBeVisible();
  await expect(pill.getByRole("link")).toHaveText(["Goods"]);
  await expect(pill.getByRole("link")).toHaveAttribute(
    "href",
    /\/dashboard\/goods$/,
  );
  await expect(name).toHaveText("Blue cup");
  await expect(name).toHaveAccessibleName("Back to the top of Blue cup");

  await scrollTo(0);
  await expect(bar).toBeHidden();
  await expect(pill).toBeHidden();

  await scrollTo(1500);
  await expectToStand(row);
  await name.click();
  await expect.poll(() => column.evaluate((e) => e.scrollTop)).toBe(0);
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(bar).toBeHidden();
  await expect(pill).toBeHidden();
});

test("a press on a word of the path presses the link in the head, and with a key held it stays a plain link", async ({
  page,
}) => {
  const { head, row, pill, scrollTo } = await open(page, "tried");
  // Says of each press whether the link in the head was pressed too, and keeps the page where it is.
  await head.getByRole("link").evaluate((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      document.body.dataset.pressed = "head";
    });
  });
  const keepHere = () =>
    page.evaluate(() => {
      delete document.body.dataset.pressed;
      addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      });
    });
  const body = page.locator("body");
  await scrollTo(600);
  await expectToStand(row);
  await keepHere();
  await pill.getByRole("link").click({ modifiers: ["Shift"] });
  await expect(body).not.toHaveAttribute("data-pressed");
  await pill.getByRole("link").click();
  await expect(body).toHaveAttribute("data-pressed", "head");
});

test("DFRM-0041 the page's own buttons stand in the bar while it is there, work, and are back in the head afterwards, none of them twice", async ({
  page,
}) => {
  const { head, row, seat, bar, scrollTo } = await open(page, "tried");
  const buttons = head.getByTestId("page-header-actions").getByRole("button");
  await expect(buttons).toHaveText(["Preview", "Save"]);

  // Each button is marked by hand, so a second drawing of one would have no mark; and every
  // change of the page is watched for a moment with more or fewer of them than one of each.
  await buttons.evaluateAll((elements) => {
    for (const [index, element] of elements.entries())
      element.dataset.held = String(index);
    const count = () => {
      for (const label of ["Preview", "Save"]) {
        const drawn = [...document.querySelectorAll("button")].filter(
          (button) => button.textContent.startsWith(label),
        ).length;
        if (drawn !== 1) document.body.dataset.counted = `${label} ${drawn}`;
      }
    };
    new MutationObserver(count).observe(document.body, {
      childList: true,
      subtree: true,
    });
  });
  const expectSame = async (place: Locator, texts: string[]) => {
    const held = place.getByRole("button").and(page.locator("[data-held]"));
    await expect(held).toHaveText(texts);
    await expect(held.first()).toHaveAttribute("data-held", "0");
    await expect(held.last()).toHaveAttribute("data-held", "1");
  };

  await buttons.last().click();
  await expectSame(head, ["Preview", "Save 1"]);

  await scrollTo(600);
  await expect(bar).toBeVisible();
  await expect(seat).toHaveAccessibleName("Blue cup actions");
  await expectSame(seat, ["Preview", "Save 1"]);
  await expect(head.getByRole("button")).toHaveCount(0);
  await expectToStand(row);
  await seat.getByRole("button", { name: "Save" }).click();
  await seat.getByRole("button", { name: "Save" }).click();
  await seat.getByRole("button", { name: "Preview" }).click();
  await expectSame(seat, ["Preview 1", "Save 3"]);

  await scrollTo(0);
  await expect(bar).toBeHidden();
  await expectSame(head, ["Preview 1", "Save 3"]);
  await expect(seat.locator("*")).toHaveCount(0);
  await expect(page.locator("[data-stream-bar-actions-rest]")).toHaveCount(0);
  await buttons.last().click();
  await expectSame(head, ["Preview 1", "Save 4"]);
  await expect(page.locator("body")).not.toHaveAttribute("data-counted");
});

test("DFRM-0042 on a phone where the buttons have no room beside the title they stay in the head, and a long title ends with three dots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { head, seat, bar, pill, name, scrollTo } = await open(page, "no-room");
  await scrollTo(600);
  await expect(bar).toBeVisible();
  await expect(head.getByRole("button")).toHaveText([
    "Publish this change to every page of the shop",
  ]);
  await expect(seat).toBeHidden();
  await expect(seat.locator("*")).toHaveCount(0);

  const text = name.locator("span");
  await expect(text).toHaveCSS("text-overflow", "ellipsis");
  expect(
    await text.evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeGreaterThan(0);
  const glass = await boxOf(bar);
  for (const part of [pill, name, text]) {
    const box = await boxOf(part);
    expect(box.x).toBeGreaterThanOrEqual(glass.x);
    expect(box.x + box.width).toBeLessThanOrEqual(glass.x + glass.width);
  }

  // In a wide window the same button has room in the bar.
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(seat.getByRole("button")).toBeVisible();
  await expect(head.getByRole("button")).toHaveCount(0);
});

test("DFRM-0043 a menu that hangs open below a button in the bar is seen whole", async ({
  page,
}) => {
  const { row: band, seat, scrollTo } = await open(page, "menu");
  await scrollTo(600);
  await expectToStand(band);
  const rows = seat.locator(".dropdown-content").getByRole("button");
  await expect(rows).toHaveCount(0);
  await seat.getByRole("button", { name: "More" }).click();
  await expect(rows).toHaveText(["Copy", "Print", "Archive", "Delete"]);

  for (const row of await rows.all()) {
    await expect(row).toBeInViewport({ ratio: 1 });
    // Nothing cuts it off or lies over it: it is what the pointer meets at each of its ends.
    await expect
      .poll(() =>
        row.evaluate((element) => {
          const { left, right, top, bottom } = element.getBoundingClientRect();
          const middle = (top + bottom) / 2;
          return [
            [left + 2, middle],
            [right - 2, middle],
            [(left + right) / 2, top + 2],
            [(left + right) / 2, bottom - 2],
          ].every(([x, y]) => document.elementFromPoint(x, y) === element);
        }),
      )
      .toBe(true);
    await row.click();
  }
  await expect(rows).toHaveText(["Copy 1", "Print 1", "Archive 1", "Delete 1"]);
});

test("DFRM-0044 the page goes while its buttons stand in the bar: no error, and nothing of it is left", async ({
  page,
}) => {
  const faults = faultsOf(page);
  const { column, row, seat, scrollTo } = await open(page, "tried");
  await scrollTo(600);
  await expect(seat.getByRole("button")).toHaveText(["Preview", "Save"]);

  await page.getByRole("button", { name: "Take the page away" }).click();
  await expect(row).toHaveCount(0);
  await expect(column.locator("*")).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveText(["Take the page away"]);
  expect(faults).toEqual([]);
});

test("each page in the column has its own bar, which leaves with it", async ({
  page,
}) => {
  const { bar, row, name, seat, heading, scrollTo } = await open(
    page,
    "two-pages",
  );
  const article = page.locator("article");
  await expect(row).toHaveCount(2);
  const [first, second] = [bar.nth(0), bar.nth(1)];
  const before = await boxOf(article.first());

  await scrollTo(600);
  await expect(first).toBeVisible();
  await expect(name.first()).toHaveText("Blue cup");
  await expect(seat.first().getByRole("button")).toHaveText(["Save"]);
  await expect(second).toBeHidden();
  const { y: top } = await boxOf(row.first());

  // At nine tenths of its page it stops, and is taken out of sight by the scroll.
  await scrollTo(before.height * 0.9);
  await expect
    .poll(async () => (await boxOf(row.first())).y)
    .toBeLessThan(top - 20);
  const leaving = await boxOf(row.first());
  const around = await boxOf(article.first());
  expect(leaving.y + leaving.height).toBeCloseTo(
    around.y + around.height * 0.9,
    0,
  );
  await scrollTo(before.height * 0.95);
  await expect(first).not.toBeInViewport();
  await expect(second).toBeHidden();
  await expect(heading.nth(1)).toBeInViewport();

  await scrollTo(before.height + 600);
  await expect(second).toBeInViewport();
  await expect(name.nth(1)).toHaveText("Red plate");
  await expect(seat.nth(1).getByRole("button")).toHaveText(["Send"]);
  await expect(first).not.toBeInViewport();
  expect((await boxOf(row.nth(1))).y).toBe(top);
});

test("the buttons glide into the small bar, and with less motion they are there at once", async ({
  page,
}) => {
  const { row, seat, scrollTo } = await open(page, "tried");
  await scrollTo(600);
  await expectToStand(row);
  await expect(seat.getByRole("button")).toHaveText(["Preview", "Save"]);
  // The module put something before the name.
  await expect(seat).toHaveCSS(
    "animation-name",
    /^[^,]+fc-stream-turn-seat-enter$/,
  );
  await expect(seat).toHaveCSS("animation-duration", "0.2s");
  const [enter = ""] = await motionsOf(seat);
  expect(await hasMotion(page, enter)).toBe(true);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const calm = await open(page, "tried");
  await calm.scrollTo(600);
  await expect(calm.seat.getByRole("button")).toHaveText(["Preview", "Save"]);
  await expect(calm.seat).toHaveCSS("animation-name", "none");
});

test("buttons without room scroll sideways in the small bar, and the end that is cut fades", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    const { seat, bar, scrollTo } = await open(page, "many-buttons");
    await scrollTo(600);
    await expect(bar).toBeVisible();
    const buttons = seat.getByRole("button");
    await expect(buttons).toHaveText([
      "Preview",
      "Duplicate",
      "Archive",
      "Save",
    ]);

    // It begins at its end: the last button is whole in sight, and the first one is cut.
    await expect(seat).toHaveCSS("overflow-x", "auto");
    const { left, most } = await seat.evaluate((element) => ({
      left: element.scrollLeft,
      most: element.scrollWidth - element.clientWidth,
    }));
    expect(most).toBeGreaterThan(1);
    expect(Math.abs(most - left)).toBeLessThanOrEqual(1);
    await expect(buttons.last()).toBeInViewport({ ratio: 1 });
    await expect(buttons.first()).not.toBeInViewport({ ratio: 1 });

    await expect(seat).not.toHaveCSS("mask-image", "none");
    const motions = await motionsOf(seat);
    expect(motions).toHaveLength(2);
    const [enter = "", ends = ""] = motions;
    expect(ends).toMatch(/.fc-stream-turn-seat-ends$/);
    expect(await hasMotion(page, ends)).toBe(true);
    if (reducedMotion === "reduce") {
      expect(enter).toBe("none");
    } else {
      expect(enter).toMatch(/.fc-stream-turn-seat-enter$/);
      expect(await hasMotion(page, enter)).toBe(true);
    }
  }
});
