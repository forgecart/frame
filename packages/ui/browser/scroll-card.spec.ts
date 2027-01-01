import { expect, test, type Locator, type Page } from "@playwright/test";

/** Opens a state of the sheet, once its page can be used. */
async function open(
  page: Page,
  state: string,
  reducedMotion: "reduce" | "no-preference" = "reduce",
) {
  await page.emulateMedia({ reducedMotion });
  await page.goto(`/parts/scroll-card/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    card: page.locator("[data-hidden-start]"),
    list: page.getByTestId("dl-scroll-card-viewport"),
    entries: page.locator("[data-dl-scroll-item]"),
    /** The counts at the two ends, each hidden while nothing is out of sight there. */
    start: page.getByTestId("dl-scroll-card-more-start"),
    end: page.getByTestId("dl-scroll-card-more-end"),
  };
}

type Card = Awaited<ReturnType<typeof open>>;

/** Each end says how many entries are out of sight there, and one without such an entry says nothing. */
async function expectHidden(
  { card, start, end }: Card,
  [atStart, atEnd]: readonly [number, number],
) {
  await expect(card).toHaveAttribute("data-hidden-start", `${atStart}`);
  await expect(card).toHaveAttribute("data-hidden-end", `${atEnd}`);
  for (const [count, hidden, text] of [
    [start, atStart, `${atStart}`],
    [end, atEnd, `+${atEnd}`],
  ] as const) {
    if (hidden === 0) await expect(count).toBeHidden();
    else {
      await expect(count).toBeVisible();
      await expect(count).toHaveText(text);
    }
  }
}

/** How deep the list fades at its start and at its end. */
const fadesOf = (list: Locator) =>
  list.evaluate((element) => {
    const style = getComputedStyle(element);
    return ["start", "end"].map((end) =>
      style.getPropertyValue(`--dl-scroll-card-fade-${end}`).trim(),
    );
  });

/** Scrolls the list to `offset` px from its start, whichever way it lies. */
const scrollTo = (list: Locator, offset: number) =>
  list.evaluate(
    (element, px) => element.scrollTo({ left: px, top: px }),
    offset,
  );

const offsetOf = (list: Locator) =>
  list.evaluate((element) => element.scrollLeft + element.scrollTop);

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It is not drawn.");
  return box;
}

/** How many px of clear sight are left between an entry of a standing list and the nearer fading; below 0 it reaches into it. */
async function clearanceOf(list: Locator, entry: Locator) {
  const [fadeStart, fadeEnd] = (await fadesOf(list)).map(Number.parseFloat);
  const around = await boxOf(list);
  const { y, height } = await boxOf(entry);
  return Math.min(
    y - (around.y + fadeStart),
    around.y + around.height - fadeEnd - (y + height),
  );
}

/** Opens the list whose entry 15 is marked, in a page that scrolls too, and waits until that entry is in sight. */
async function openKept(page: Page, motion?: "reduce" | "no-preference") {
  const card = await open(page, "kept", motion);
  await expectOffset(page, card, 236);
  return keptOf(page, card);
}

/** The parts of a page with a marked entry, and its buttons. */
function keptOf(page: Page, card: Card) {
  return {
    ...card,
    entry: (number: number) => card.entries.nth(number - 1),
    /** The box that gives the card its size. */
    box: card.card.locator(".."),
    press: (name: string) =>
      page.getByRole("button", { name, exact: true }).click(),
  };
}

/** The list is scrolled by `offset` px, and the page around the card by none. */
async function expectOffset(page: Page, { list }: Card, offset: number) {
  await expect.poll(() => offsetOf(list)).toBe(offset);
  expect(await offsetOf(page.locator("#page-around"))).toBe(0);
}

/** Scrolls the marked entry out of sight, as a person does, and waits until the card has heard of it. */
async function scrollAway(card: Card) {
  await scrollTo(card.list, 0);
  await expectHidden(card, [0, 11]);
}

/** Waits until the card has heard of its size and of a scroll that followed. */
const settled = (page: Page) =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 4; frame += 1)
      await new Promise((drawn) => requestAnimationFrame(drawn));
  });

/** How far the lower edge of an entry stands above the foot of the card, in px. */
async function aboveFoot(list: Locator, entry: Locator) {
  const around = await boxOf(list);
  const { y, height } = await boxOf(entry);
  return around.y + around.height - (y + height);
}

/** The entry stands in the card, clear of its fading. */
const expectWhole = (list: Locator, entry: Locator) =>
  expect.poll(() => clearanceOf(list, entry)).toBeGreaterThanOrEqual(0);

test("SETT-0020 a card whose entries all fit shows no count and no fading at either end; standing and lying", async ({
  page,
}) => {
  for (const state of ["fits", "fits-lying"]) {
    const card = await open(page, state);
    await expect(card.entries).toHaveCount(4);
    await expectHidden(card, [0, 0]);
    expect(await fadesOf(card.list), state).toEqual(["0px", "0px"]);
  }
});

test("SETT-0021 with five entries past the end the count there reads +5, and there is none at the start; standing and lying", async ({
  page,
}) => {
  for (const state of ["five-more", "five-more-lying"])
    await expectHidden(await open(page, state), [0, 5]);
});

test("SETT-0022 in the middle of the list each end says how many entries are out of sight there; standing and lying", async ({
  page,
}) => {
  for (const [state, offset] of [
    ["five-more", 128],
    ["five-more-lying", 380],
  ] as const) {
    const card = await open(page, state);
    await scrollTo(card.list, offset);
    await expectHidden(card, [3, 3]);
  }
});

test("SETT-0023 at the end of the list the start alone has a count, and none stays behind the last entry; standing and lying", async ({
  page,
}) => {
  for (const state of ["five-more", "five-more-lying"]) {
    const card = await open(page, state);
    await scrollTo(card.list, 10_000);
    await expectHidden(card, [5, 0]);
  }
});

test("SETT-0024 one press of the count at the end shows the last entry whole, that count goes, and the one at the start says how many are above; standing and lying", async ({
  page,
}) => {
  for (const state of ["one-page", "one-page-lying"]) {
    const card = await open(page, state);
    await expectHidden(card, [0, 2]);
    await card.end.click();
    await expectHidden(card, [2, 0]);
    const last = await boxOf(card.entries.last());
    const around = await boxOf(card.list);
    expect(last.x, state).toBeGreaterThanOrEqual(around.x);
    expect(last.y, state).toBeGreaterThanOrEqual(around.y);
    expect(last.x + last.width, state).toBeLessThanOrEqual(
      around.x + around.width,
    );
    expect(last.y + last.height, state).toBeLessThanOrEqual(
      around.y + around.height,
    );
  }
});

test("SETT-0025 one press of the count at the start shows the first entry, and no count stays there; standing and lying", async ({
  page,
}) => {
  for (const state of ["one-page", "one-page-lying"]) {
    const card = await open(page, state);
    await card.end.click();
    await expectHidden(card, [2, 0]);
    await card.start.click();
    await expectHidden(card, [0, 2]);
    expect(await offsetOf(card.list), state).toBe(0);
  }
});

test("SETT-0026 the end that hides something fades out and an end that hides nothing does not", async ({
  page,
}) => {
  const { list } = await open(page, "five-more");
  await expect.poll(() => fadesOf(list)).toEqual(["0px", "76px"]);
  await expect(list).toHaveCSS("mask-image", /linear-gradient\(/);
  await scrollTo(list, 10_000);
  await expect.poll(() => fadesOf(list)).toEqual(["76px", "0px"]);
});

test("SETT-0027 an entry that stands half faded at an end is pressed and answers, and only the count itself takes a press of its own", async ({
  page,
}) => {
  const card = await open(page, "five-more");
  await expectHidden(card, [0, 5]);
  const entry = await boxOf(card.entries.nth(4));
  const around = await boxOf(card.list);
  // The press lands where the list fades.
  expect(entry.y + 10).toBeGreaterThan(around.y + around.height - 76);
  await page.mouse.click(entry.x + entry.width / 2, entry.y + 10);
  await expect(page).toHaveURL(/#entry-5$/);

  const address = page.url();
  const before = await offsetOf(card.list);
  await card.end.click();
  await expect.poll(() => offsetOf(card.list)).toBeGreaterThan(before);
  expect(page.url()).toBe(address);
});

test("SETT-0028 every entry of a standing list reached with Tab, and back with Shift and Tab, stands whole and clear of fading and count", async ({
  page,
}) => {
  const card = await open(page, "five-more");
  const { list, entries, start, end } = card;
  await expectHidden(card, [0, 5]);
  async function reach(key: string, index: number) {
    await page.keyboard.press(key);
    const entry = entries.nth(index);
    await expect(entry).toBeFocused();
    await expect
      .poll(() => clearanceOf(list, entry), `Entry ${index + 1}, ${key}`)
      .toBeGreaterThanOrEqual(0);
  }

  for (let index = 0; index < 9; index += 1) await reach("Tab", index);
  await expectHidden(card, [5, 0]);
  await page.keyboard.press("Tab");
  await expect(entries.last()).not.toBeFocused();
  await expect(end).not.toBeFocused();

  await entries.last().focus();
  for (let index = 7; index >= 0; index -= 1) await reach("Shift+Tab", index);
  await expectHidden(card, [0, 5]);
  await page.keyboard.press("Shift+Tab");
  await expect(entries.first()).not.toBeFocused();
  await expect(start).not.toBeFocused();
});

test("SETT-0029 scrolled by 40 px the start fades and has no count yet; scrolled by 76 px the count stands there", async ({
  page,
}) => {
  const { card, list, start } = await open(page, "five-more");
  await scrollTo(list, 40);
  await expect.poll(async () => (await fadesOf(list))[0]).toBe("40px");
  await expect(card).toHaveAttribute("data-hidden-start", "0");
  await expect(start).toBeHidden();
  await scrollTo(list, 76);
  await expect.poll(async () => (await fadesOf(list))[0]).toBe("76px");
  await expect(start).toBeVisible();
  await expect(start).toHaveText("2");
});

test("SETT-0030 a marked entry out of sight is brought into view when the card is drawn and when the mark moves, and the page around the card has not moved; after a person has scrolled it away, a lower card leaves it away", async ({
  page,
}) => {
  const card = await openKept(page);
  const { list, entry, press } = card;
  expect(await aboveFoot(list, entry(15))).toBe(76);

  await press("Mark 3");
  await expectOffset(page, card, 0);
  await expectWhole(list, entry(3));

  await press("Mark 15");
  await expectOffset(page, card, 236);
  await scrollAway(card);
  await press("Lower");
  await expectHidden(card, [0, 14]);
  await settled(page);
  await expectOffset(page, card, 0);
});

test("a marked entry that stands in sight stays there when the card gets lower", async ({
  page,
}) => {
  const card = await openKept(page);
  await card.press("Lower");
  await expectOffset(page, card, 316);
  expect(await aboveFoot(card.list, card.entry(15))).toBe(76);
});

test("the last entry of the list stays whole at its foot when the card gets lower", async ({
  page,
}) => {
  const card = await openKept(page);
  await card.press("Mark 20");
  await expectOffset(page, card, 320);
  await settled(page);
  await card.press("Lower");
  await expectOffset(page, card, 400);
  expect(await aboveFoot(card.list, card.entry(20))).toBe(0);
});

test("a card that gets lower over many frames does not lose its marked entry on the way", async ({
  page,
}) => {
  // With motion the list glides of itself, and a glide would trail the box.
  for (const motion of ["reduce", "no-preference"] as const) {
    const card = await openKept(page, motion);
    await card.box.evaluate(async (box) => {
      for (let height = 318; height >= 240; height -= 2) {
        // Between two frames: so the card hears of its last scroll when its box is lower again already.
        await new Promise((drawn) =>
          requestAnimationFrame(() => setTimeout(drawn)),
        );
        box.style.height = `${height}px`;
      }
    });
    await settled(page);
    await expectOffset(page, card, 316);
  }
});

test("a mark that moves is followed, also when the person had scrolled the old entry away", async ({
  page,
}) => {
  const card = await openKept(page);
  await scrollAway(card);
  await card.press("Mark 20");
  await expectOffset(page, card, 320);
  expect(await aboveFoot(card.list, card.entry(20))).toBe(0);
  await expectWhole(card.list, card.entry(20));
});

test("an entry that stood in sight as it was marked stays there too, in the middle of a card that is too low for its two ends", async ({
  page,
}) => {
  const card = await openKept(page);
  await scrollAway(card);
  await card.press("Mark 3");
  await settled(page);
  await expectOffset(page, card, 0);
  await card.box.evaluate((box) => {
    box.style.height = "120px";
  });
  await expectOffset(page, card, 20);
  expect(await aboveFoot(card.list, card.entry(3))).toBe(44);
});

test("a card that was hidden and is shown again shows its marked entry again, also when the person had scrolled it away", async ({
  page,
}) => {
  const card = await openKept(page);
  await scrollAway(card);
  await card.press("Hide");
  await expect(card.list).toBeHidden();
  await settled(page);
  await card.press("Hide");
  await expectOffset(page, card, 236);
  expect(await aboveFoot(card.list, card.entry(15))).toBe(76);
});

test("a mark that moved while the card was hidden is shown once the card is there again", async ({
  page,
}) => {
  const card = await openKept(page);
  await scrollAway(card);
  await card.press("Hide");
  await expect(card.list).toBeHidden();
  await card.press("Mark 20");
  await settled(page);
  await card.press("Hide");
  await expectOffset(page, card, 320);
  expect(await aboveFoot(card.list, card.entry(20))).toBe(0);
  await expectWhole(card.list, card.entry(20));
});

test("a marked entry is shown once the card is there, also when the card was hidden as it was first drawn", async ({
  page,
}) => {
  const card = keptOf(page, await open(page, "kept-hidden"));
  await expect(card.list).toBeHidden();
  await settled(page);
  await card.press("Hide");
  await expectOffset(page, card, 236);
  expect(await aboveFoot(card.list, card.entry(15))).toBe(76);
});

test("a marked entry of a lying list is brought into view up to where the list fades", async ({
  page,
}) => {
  const { card, list, entries } = await open(page, "kept-lying");
  await expect(card).toHaveAttribute("data-hidden-end", "5");
  const beforeFading = async () => {
    const [, fadeEnd] = (await fadesOf(list)).map(Number.parseFloat);
    const around = await boxOf(list);
    const { x, width } = await boxOf(entries.nth(14));
    return Math.abs(around.x + around.width - fadeEnd - (x + width));
  };
  // The card takes an edge within one pixel of a line as on it.
  await expect.poll(beforeFading).toBeLessThanOrEqual(1);
});

test("SETT-0031 the counts are called by the words the card was given, and with less motion asked for one press moves the list at once", async ({
  page,
}) => {
  for (const [state, offset, atStart, atEnd] of [
    [
      "named",
      76,
      "1 more section above, scroll up",
      "3 more sections, scroll down",
    ],
    [
      "named-lying",
      130,
      "1 earlier section, scroll back",
      "3 more sections, scroll forward",
    ],
  ] as const) {
    const { list, start, end } = await open(page, state);
    await scrollTo(list, offset);
    for (const [count, name] of [
      [start, atStart],
      [end, atEnd],
    ] as const) {
      await expect(count).toBeVisible();
      await expect(count).toHaveAccessibleName(name);
      await expect(count).toHaveAttribute("title", name);
    }
  }

  for (const [motion, moved] of [
    ["reduce", 160],
    ["no-preference", 0],
  ] as const) {
    const { list, end } = await open(page, "named", motion);
    await expect(end).toBeVisible();
    const offset = await list.evaluate(
      (element, count) => {
        if (!(count instanceof HTMLElement)) throw new Error("No count.");
        count.click();
        return element.scrollTop;
      },
      await end.elementHandle(),
    );
    expect(offset, motion).toBe(moved);
    // With motion the list glides to the same place.
    await expect.poll(() => offsetOf(list), motion).toBe(160);
  }
});

test("while the page is hidden the card keeps its counts and its fading", async ({
  page,
}) => {
  const card = await open(page, "five-more");
  await scrollTo(card.list, 128);
  await expectHidden(card, [3, 3]);
  await card.list.evaluate(async (element) => {
    const measured = new Promise((resolve) => {
      // The card hears of its boxes first, and has drawn a moment later.
      const observer = new ResizeObserver(([{ contentRect }]) => {
        if (contentRect.height > 0) return;
        observer.disconnect();
        setTimeout(resolve, 100);
      });
      observer.observe(element);
    });
    document.documentElement.style.display = "none";
    await measured;
  });
  await expect(card.card).toHaveAttribute("data-hidden-start", "3");
  await expect(card.card).toHaveAttribute("data-hidden-end", "3");
  expect(await fadesOf(card.list)).toEqual(["76px", "76px"]);
});
