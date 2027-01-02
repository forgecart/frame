// How a picture of the sheet or of a page of the dashboard is taken and cut to its part, and how two of them are compared.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { crc32 } from "node:zlib";

import type { Browser, Page } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import { atRest } from "../apps/dashboard/browser/at-rest.ts";

/** The windows of the pictures. A part is taken on a desktop and a phone, and only a whole page on a tablet too: every kept picture stays in the history of the repository. */
const SIZES = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 834, height: 1112 },
  phone: { width: 390, height: 844 },
} as const;

type Size = keyof typeof SIZES;

/** The moment at which every picture is taken. */
const NOW = Date.parse("2026-06-01T12:00:00Z");

/** The theme that each look of the pictures is. */
const THEMES = { light: "forgecart", dark: "forgecart-dark" } as const;
type Look = keyof typeof THEMES;

/** How much of the page a picture shows on each side of its part, in px: as much as the sheet leaves there. */
const MARGIN = 24;

/** What a picture shows. */
interface Shown {
  /** `<part>/<state>`: the names of its pictures begin with the two. */
  readonly state: string;
  /** It has a picture in the size of a tablet too. */
  readonly wholePage: boolean;
  /** The address of a page of the dashboard itself. A state of the sheet has none. */
  readonly path?: string;
  /** The one size it is taken in. Without it the picture has those of every part. */
  readonly size?: Size;
  /** The button that is pressed first, by its name: what it opens is in the picture. */
  readonly press?: string;
  /** The link that is pressed first, by its name: the page it opens stands below the first one, with the line above it at the top of the column. */
  readonly open?: string;
  /** The test id of what has to stand on the page before its picture is taken. */
  readonly awaited?: string;
  /** The message that is sent first. A made-up assistant answers it, and the end of the answer stands at the end of the column. */
  readonly ask?: string;
  /** So many steps of that answer alone, in the layout `Classic`: the card over the bar stands then. Without it the answer comes to its end. */
  readonly stepsOnCard?: number;
}

/** The window of a page that keeps whether the made-up assistant waits for its next step. */
interface SteppedWindow extends Window {
  isStepAwaited?: boolean;
}

/** The pages of the dashboard itself, beside the states of the sheet. */
const PAGES: readonly Shown[] = [
  { state: "dashboard/home", wholePage: false, path: "/dashboard" },
  {
    state: "dashboard/menu",
    wholePage: false,
    path: "/dashboard",
    size: "phone",
    press: "Navigation",
  },
  {
    state: "dashboard/two-pages",
    wholePage: false,
    path: "/dashboard/samples/long",
    open: "Second page",
  },
  {
    state: "dashboard/settings-general",
    wholePage: false,
    path: "/dashboard/settings/general",
  },
  {
    state: "dashboard/settings-domains",
    wholePage: false,
    path: "/dashboard/settings/domains",
    awaited: "domain-shop.example.com",
  },
  {
    state: "dashboard/answered",
    wholePage: false,
    path: "/dashboard",
    ask: "Make the title larger",
  },
  {
    state: "dashboard/answer-card",
    wholePage: false,
    path: "/dashboard",
    ask: "Make the title larger",
    // The whole answer is there. With one step more the card would fold away, for the answer says only that it is done.
    stepsOnCard: 12,
  },
];

/** Pictures by their names, `<part>--<state>--<look>--<size>`. */
export type Pictures = ReadonlyMap<string, Buffer>;

/** A state as the browser drew it. */
export interface Shot {
  /** The whole window. */
  readonly window: Buffer;
  /** The same window with nothing in it. */
  readonly ground: PNG;
  /** Where it stands in the window belongs to its look, as with a page or a message in the corner: its picture is the whole window. */
  readonly whole: boolean;
}

/** What was taken, by the names of the pictures. */
export type Shots = ReadonlyMap<string, Shot>;

/** The states that the sheet at `address` lists, and the pages of the dashboard; with `parts` those of these parts alone. */
async function statesOf(
  browser: Browser,
  address: string,
  parts: readonly string[],
): Promise<Shown[]> {
  const page = await browser.newPage();
  const answer = await page.goto(`${address}/parts`);
  if (!answer?.ok())
    throw new Error(
      "There is no sheet: the server has to be started with FRAME_PARTS_SHEET=1.",
    );
  const listed = await page
    .locator("a:not([data-no-picture])")
    .evaluateAll((links) =>
      links.map((link) => ({
        state: (link.getAttribute("href") ?? "").slice("/parts/".length),
        wholePage: link.hasAttribute("data-whole-page"),
      })),
    );
  await page.close();

  const states: Shown[] = [...listed, ...PAGES];
  const unknown = parts.filter(
    (part) => !states.some(({ state }) => state.startsWith(`${part}/`)),
  );
  if (unknown.length > 0)
    throw new Error(`The sheet has no part ${unknown.join(", ")}.`);
  return states.filter(
    ({ state }) =>
      parts.length === 0 || parts.some((part) => state.startsWith(`${part}/`)),
  );
}

/**
 * The picture of a page that has come to rest. A part that measures its boxes draws once more when it is
 * shown again, so a picture is kept only when the next one has the same bytes.
 */
async function pictureAtRest(page: Page, state: string): Promise<Buffer> {
  const take = () => page.screenshot({ animations: "disabled" });
  let picture = await take();
  for (let tries = 0; tries < 10; tries += 1) {
    const next = await take();
    if (next.equals(picture)) return picture;
    picture = next;
  }
  throw new Error(`${state} does not come to rest.`);
}

/** Opens the page that the link `name` leads to, and waits until it has come to rest below the first one. */
async function openBelow(page: Page, name: string): Promise<void> {
  await atRest(page);
  const pages = page.getByRole("article");
  await pages.last().getByRole("link", { name, exact: true }).click();
  await pages.nth(1).waitFor();
  await atRest(page);
}

/** Sends `message` to the assistant, and waits until the whole answer is there and nothing stands over the box any more. */
async function askAssistant(page: Page, message: string): Promise<void> {
  const box = page.getByRole("textbox", { name: "Ask the assistant" });
  await box.fill(message);
  await box.press("Enter");
  const tab = page.getByTestId("command-bar-errand");
  await tab.waitFor();
  // Asked once for each drawing, and each time the answer goes on by one step. An event that comes while no step is
  // waited for does nothing. The tab says at every width that it is done; the box does so only where a line has room.
  await page.waitForFunction(() => {
    const done = "[data-testid='command-bar-errand'][data-mark='done']";
    if (document.querySelector(done) !== null) return true;
    window.dispatchEvent(new Event("frame-sample-next"));
    return false;
  });
  await tab.waitFor({ state: "detached" });
  await atRest(page);
}

/** Chooses the layout `Classic` in the person's menu, which a phone has in the menu over the bar. */
async function chooseClassic(page: Page, size: Size): Promise<void> {
  const opener = page.getByRole("button", { name: "Navigation" });
  const isInBar = size === "phone";
  if (isInBar) await opener.click();
  await page
    .getByTestId(isInBar ? "phone-menu" : "sidebar")
    .getByTestId("profile-menu-trigger")
    .click();
  await page.getByRole("menuitemradio", { name: "Classic" }).click();
  await page.getByRole("feed").waitFor({ state: "detached" });
  if (isInBar) await opener.click();
  await page.mouse.move(0, 0);
  await atRest(page);
}

/** Sends `message` to the assistant, lets the answer go on by so many steps, and waits until the card with it stands still. */
async function askOnCard(
  page: Page,
  message: string,
  steps: number,
): Promise<void> {
  // An event that comes while no step is waited for does nothing, so it is noted when one is.
  await page.evaluate(() => {
    const stepped: SteppedWindow = window;
    const listen = window.addEventListener;
    window.addEventListener = (...given: Parameters<typeof listen>) => {
      if (given[0] === "frame-sample-next") stepped.isStepAwaited = true;
      listen.apply(window, given);
    };
  });
  const box = page.getByRole("textbox", { name: "Ask the assistant" });
  await box.fill(message);
  await box.press("Enter");
  for (let step = 1; step <= steps; step += 1) {
    await page.waitForFunction(
      () => (window as SteppedWindow).isStepAwaited === true,
    );
    await page.evaluate(() => {
      (window as SteppedWindow).isStepAwaited = false;
      window.dispatchEvent(new Event("frame-sample-next"));
    });
  }
  await page.waitForFunction(
    () => (window as SteppedWindow).isStepAwaited === true,
  );
  await page.getByTestId("command-bar-answer").waitFor();
  await tabAtRest(page);
  await atRest(page);
}

/** Waits until the tab over the bar says its newest line: of those that come fast each stands for 900 ms first. */
async function tabAtRest(page: Page): Promise<void> {
  await page.getByTestId("command-bar-errand").evaluate(
    (tab) =>
      new Promise<void>((done) => {
        const rests = () => setTimeout(done, 1200);
        let atLast = rests();
        new MutationObserver(() => {
          clearTimeout(atLast);
          atLast = rests();
        }).observe(tab, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      }),
  );
}

/** Brings the end of the column into view, at once. */
function bringEndIntoView(page: Page): Promise<void> {
  return page.locator("#layout-content").evaluate((column) => {
    column.scrollTo({ top: column.scrollHeight, behavior: "instant" });
  });
}

/** Brings the line above the page that was opened last to the top of the column, at once. */
function bringLineToTop(page: Page): Promise<void> {
  return page.locator("#layout-content").evaluate((column) => {
    const line = [
      ...column.querySelectorAll("[data-stream-turn-line='trail']"),
    ].at(-1);
    if (line === undefined) throw new Error("No line stands above a page.");
    const top =
      line.getBoundingClientRect().top - column.getBoundingClientRect().top;
    column.scrollBy({ top, behavior: "instant" });
  });
}

/** Brings the column to its top, at once. */
function bringPageToTop(page: Page): Promise<void> {
  return page
    .locator("#layout-content")
    .evaluate((column) => column.scrollTo({ top: 0, behavior: "instant" }));
}

/**
 * The window of a page, painted at once: painted in several steps it has now and then a pixel of a slightly other shade.
 * Out of sight the column of the opened pages loses its place, and `toPlace` brings it there again.
 */
async function windowOf(
  page: Page,
  state: string,
  toPlace?: (page: Page) => Promise<void>,
): Promise<Buffer> {
  const focused = await page.evaluateHandle(() => {
    const { activeElement } = document;
    document.documentElement.style.display = "none";
    return activeElement;
  });
  await page.screenshot();
  await focused.evaluate((element) => {
    document.documentElement.style.display = "";
    // What is out of sight loses the keyboard, and with it the ring that shows it.
    if (element instanceof HTMLElement) element.focus({ preventScroll: true });
  });
  if (toPlace !== undefined) {
    // Nobody keeps this one: with it the page is laid out again.
    await page.screenshot();
    await toPlace(page);
  }
  return pictureAtRest(page, state);
}

/** Takes all that stands on a page out of it and gives its window. The body alone draws the ground, as high as it is. */
async function groundOf(page: Page): Promise<PNG> {
  // Out and not only hidden: a rule for a page that has some part in it, `body:has(...)`, would draw on the ground too.
  await page.evaluate(() => {
    document.body.replaceChildren();
    document.body.style.minHeight = "100vh";
  });
  return PNG.sync.read(await windowOf(page, "The empty page"));
}

/** Whether something is fixed to the window, as a message, a drawer and a question are. A menu is so too, but it stands beside its button. */
function isFixed(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    [...document.querySelectorAll("body *")].some(
      (element) =>
        getComputedStyle(element).position === "fixed" &&
        !element.matches("[popover]") &&
        element.clientWidth * element.clientHeight > 0 &&
        element.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        }),
    ),
  );
}

/**
 * Takes the pictures of the sheet and of the dashboard at `address`, with `parts` of these parts alone:
 * at one fixed time, without motion, and each once the look and the typeface are there.
 */
export async function takePictures(
  browser: Browser,
  address: string,
  parts: readonly string[] = [],
): Promise<Shots> {
  const states = await statesOf(browser, address, parts);
  const taken = new Map<string, Shot>();

  async function newPage(look: Look, size: Size): Promise<Page> {
    const page = await browser.newPage({
      viewport: SIZES[size],
      deviceScaleFactor: 1,
      colorScheme: look,
      reducedMotion: "reduce",
    });
    // So an avatar can make no code of an e-mail address: it asks nobody for a picture, and draws the letters from the first moment on.
    await page.addInitScript(() =>
      Object.defineProperty(crypto, "subtle", { value: undefined }),
    );
    return page;
  }

  async function takeAll(look: Look, size: Size) {
    const timeless = await newPage(look, size);
    // The clock stands still, or what goes away after its time would be gone.
    await timeless.clock.install({ time: NOW - 60_000 });
    await timeless.clock.pauseAt(NOW);
    let ground: PNG | undefined;
    for (const shown of states) {
      const { state, wholePage, path, size: only, press, open, ask } = shown;
      const { stepsOnCard } = shown;
      if (size === "tablet" && !wholePage) continue;
      if (only !== undefined && only !== size) continue;
      // With a clock that stands still no page opens, and with a made-up one that runs it comes to rest too low. No page shown this way has a time on it; an answer has one.
      const moves = open !== undefined || ask !== undefined;
      const page = moves ? await newPage(look, size) : timeless;
      if (ask !== undefined) {
        // The date alone stands still, so no line says another age.
        await page.clock.setFixedTime(NOW);
        await page
          .context()
          .addCookies([
            { name: "frame-sample", value: "chat-by-hand", url: address },
          ]);
      }
      if (path === undefined) {
        await page.goto(`${address}/parts/${state}?look=${look}`);
        await page.waitForFunction(
          (theme) => document.documentElement.dataset.theme === theme,
          THEMES[look],
        );
      } else {
        // It knows no look in its address and follows the browser's own. The mark is there once the browser has taken the page over.
        await page.goto(`${address}${path}`);
        await page.locator("[data-stream-turn-address]").waitFor();
        // The button in the bar is locked and pale until it is known how the last publish stands.
        // That answer comes by a timer. A page whose clock runs has it by itself, and `runFor` would give it a made-up one.
        if (page === timeless) await page.clock.runFor(100);
        await page
          .locator('[data-testid="command-bar-publish"]:enabled')
          .waitFor();
        if (shown.awaited !== undefined)
          await page.getByTestId(shown.awaited).waitFor();
      }
      if (press !== undefined) {
        await page.getByRole("button", { name: press }).click();
        // A finger leaves no light on what it pressed.
        await page.mouse.move(0, 0);
      }
      if (open !== undefined) {
        await openBelow(page, open);
        await page.mouse.move(0, 0);
      }
      if (ask !== undefined && stepsOnCard === undefined)
        await askAssistant(page, ask);
      if (ask !== undefined && stepsOnCard !== undefined) {
        await chooseClassic(page, size);
        await askOnCard(page, ask, stepsOnCard);
      }
      await page.evaluate(async () => {
        await document.fonts.load('16px "Inter Variable"');
        await document.fonts.ready;
        // No setting stops a drawing that moves by itself, as the spinner does: it is taken without its movement.
        for (const element of document.querySelectorAll<HTMLElement>(
          "body *",
        )) {
          const { maskImage } = getComputedStyle(element);
          const still = maskImage.replaceAll(/%3Canimate.*?\/%3E/g, "");
          if (still !== maskImage) element.style.maskImage = still;
        }
      });
      const whole = wholePage || path !== undefined || (await isFixed(page));
      let toPlace: ((page: Page) => Promise<void>) | undefined;
      if (path !== undefined) toPlace = bringPageToTop;
      if (open !== undefined) toPlace = bringLineToTop;
      if (ask !== undefined && stepsOnCard === undefined)
        toPlace = bringEndIntoView;
      const window = await windowOf(page, state, toPlace);
      ground ??= await groundOf(page);
      taken.set([...state.split("/"), look, size].join("--"), {
        window,
        ground,
        whole,
      });
      if (page !== timeless) await page.close();
    }
    await timeless.close();
  }

  await Promise.all(
    (["light", "dark"] as const).flatMap((look) =>
      (["desktop", "tablet", "phone"] as const).map((size) =>
        takeAll(look, size),
      ),
    ),
  );
  return new Map([...taken].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The pictures of a folder; with `parts` of these parts alone. */
export function readPictures(
  folder: string,
  parts: readonly string[] = [],
): Pictures {
  const files = readdirSync(folder).filter((file) => file.endsWith(".png"));
  return new Map(
    files
      .map((file) => basename(file, ".png"))
      .filter(
        (name) =>
          parts.length === 0 || parts.includes(name.split("--")[0] ?? ""),
      )
      .map((name) => [name, readFileSync(join(folder, `${name}.png`))]),
  );
}

export function writePictures(folder: string, pictures: Pictures): void {
  mkdirSync(folder, { recursive: true });
  for (const [name, picture] of pictures)
    writeFileSync(join(folder, `${name}.png`), picture);
}

/** A piece of a window; `right` and `bottom` are the first pixels behind it. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * The piece of a window that its picture shows: everything that is there and not on the empty ground, so with a shadow,
 * a ring and an open menu, and the margin around it. Without anything there it is the whole window.
 */
function boxOf(window: PNG, ground: PNG): Box {
  const { width, height } = window;
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const at = 4 * (y * width + x);
      if (window.data.readUInt32LE(at) === ground.data.readUInt32LE(at))
        continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  if (right === 0) return { left: 0, top: 0, right: width, bottom: height };
  return {
    left: Math.max(left - MARGIN, 0),
    top: Math.max(top - MARGIN, 0),
    right: Math.min(right + MARGIN, width),
    bottom: Math.min(bottom + MARGIN, height),
  };
}

const isWhole = ({ left, top, right, bottom }: Box, window: PNG) =>
  left + top === 0 && right === window.width && bottom === window.height;

// A PNG begins with 8 bytes that say what it is and 25 that hold its size. Behind them a picture that was cut has one
// piece more, `oFFs`: the format has it for the place from which a picture was taken. Whoever shows a picture leaves it out.
const PLACE_AT = 33;

/** Cuts a piece out of a window; the picture itself says where the piece was. */
function cut(window: PNG, { left, top, right, bottom }: Box): Buffer {
  const piece = new PNG({ width: right - left, height: bottom - top });
  const { width, height } = piece;
  PNG.bitblt(window, piece, left, top, width, height, 0, 0);
  // Packed this way the ground, which changes its shade from pixel to pixel, takes half the bytes.
  const picture = PNG.sync.write(piece, {
    colorType: 2,
    filterType: 0,
    deflateStrategy: 0,
  });

  const place = Buffer.alloc(21);
  place.writeUInt32BE(9, 0);
  place.write("oFFs", 4, "latin1");
  place.writeInt32BE(left, 8);
  place.writeInt32BE(top, 12);
  place.writeUInt32BE(crc32(place.subarray(4, 17)), 17);
  return Buffer.concat([
    picture.subarray(0, PLACE_AT),
    place,
    picture.subarray(PLACE_AT),
  ]);
}

/** Where in its window a picture was cut out; none for a whole window. */
function placeOf(picture: Buffer): { left: number; top: number } | undefined {
  if (picture.toString("latin1", PLACE_AT + 4, PLACE_AT + 8) !== "oFFs") return;
  return {
    left: picture.readInt32BE(PLACE_AT + 8),
    top: picture.readInt32BE(PLACE_AT + 12),
  };
}

/** The pictures to look at and to keep: of each state the part alone, or the whole window where that is its look. */
export function cutPictures(taken: Shots): Pictures {
  return new Map(
    [...taken].map(([name, { window, ground, whole }]) => {
      if (whole) return [name, window];
      const now = PNG.sync.read(window);
      const box = boxOf(now, ground);
      return [name, isWhole(box, now) ? window : cut(now, box)];
    }),
  );
}

/** The names of those in `kept` that are a whole window although their part is smaller, as every picture was at first. */
export function uncutPictures(kept: Pictures, taken: Shots): string[] {
  return [...taken]
    .filter(([name, { window, ground, whole }]) => {
      const picture = kept.get(name);
      if (picture === undefined || whole || placeOf(picture) !== undefined)
        return false;
      const now = PNG.sync.read(window);
      return !isWhole(boxOf(now, ground), now);
    })
    .map(([name]) => name);
}

/** Those of what was taken that have no kept picture, or one of which a single pixel is another. */
export function othersOf(kept: Pictures, taken: Shots): Shots {
  return new Map(
    [...taken].filter(([name, shot]) => {
      const picture = kept.get(name);
      if (picture === undefined) return true;
      if (picture.equals(shot.window)) return false;
      const both = bothWindows(picture, shot);
      return !both?.before.data.equals(both.now.data);
    }),
  );
}

/** Those of what was taken that a change has to bring: each without a kept picture or with another pixel, however alike the two look, and each that is kept as a whole window without need. */
export function renewedOf(kept: Pictures, taken: Shots): Shots {
  const renewed = new Map(othersOf(kept, taken));
  for (const name of uncutPictures(kept, taken)) {
    const shot = taken.get(name);
    if (shot) renewed.set(name, shot);
  }
  return renewed;
}

/** What became of one picture beside the one of the same name. */
export interface Compared {
  readonly name: string;
  readonly result: "same" | "different" | "missing";
  /** How many pixels of the window are others, from 0 to 1; none where one of the two pictures is missing. */
  readonly share?: number;
}

/** Puts what was taken beside the earlier picture of the same name. One that only one side has is missing. */
export function comparePictures(earlier: Pictures, taken: Shots): Compared[] {
  const names = [...new Set([...taken.keys(), ...earlier.keys()])].sort();
  return names.map((name) => {
    const picture = earlier.get(name);
    const shot = taken.get(name);
    if (picture === undefined || shot === undefined)
      return { name, result: "missing" };
    const both = bothWindows(picture, shot);
    if (both === undefined) return { name, result: "different", share: 1 };
    const { before, now } = both;
    const others = countOthers(before, now);
    return {
      name,
      // A part covers little of its window: a leeway of a thousandth of all pixels would let a whole word change.
      result: others === 0 ? "same" : "different",
      share: others / (now.width * now.height),
    };
  });
}

/** For each name that both have the earlier picture, the new one and what differs side by side, without the empty ground around them. */
export function pairPictures(earlier: Pictures, taken: Shots): Pictures {
  const pairs = new Map<string, Buffer>();
  for (const [name, shot] of taken) {
    const picture = earlier.get(name);
    const both = picture && bothWindows(picture, shot);
    if (!both) continue;
    const { before, now } = both;
    const difference = new PNG({ width: now.width, height: now.height });
    countOthers(before, now, difference);
    const boxes = [boxOf(before, shot.ground), boxOf(now, shot.ground)];
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));
    const width = Math.max(...boxes.map((box) => box.right)) - left;
    const height = Math.max(...boxes.map((box) => box.bottom)) - top;
    const pair = new PNG({ width: 3 * width, height });
    for (const [at, window] of [before, now, difference].entries())
      PNG.bitblt(window, pair, left, top, width, height, at * width, 0);
    pairs.set(name, PNG.sync.write(pair));
  }
  return pairs;
}

/**
 * The earlier picture and the new one as whole windows, also where the earlier one is a part alone. Beside that part there was
 * nothing when it was cut, so it is laid on the empty ground again, at its place: a part that moved differs, and so does one
 * that now draws beyond its picture. Nothing where the earlier picture is of a larger window.
 */
function bothWindows(picture: Buffer, { window, ground }: Shot) {
  const earlier = PNG.sync.read(picture);
  const now = PNG.sync.read(window);
  const { width, height } = now;
  const { left, top } = placeOf(picture) ?? { left: 0, top: 0 };
  if (left + earlier.width > width || top + earlier.height > height) return;

  const before = new PNG({ width, height });
  ground.data.copy(before.data);
  PNG.bitblt(earlier, before, 0, 0, earlier.width, earlier.height, left, top);
  return { before, now };
}

/** How many pixels are others to the eye: a shade that is hardly another one, and the soft edge of a letter, do not count. */
function countOthers(before: PNG, now: PNG, difference?: PNG): number {
  const { width, height } = now;
  return pixelmatch(before.data, now.data, difference?.data, width, height, {
    threshold: 0.1,
  });
}

/** A line for each picture: part, state, look, size, the share of different pixels in per cent, and the result. */
export function tableOf(compared: readonly Compared[]): string {
  const lines = compared.map(({ name, result, share }) =>
    [
      ...name.split("--"),
      share === undefined ? "" : (100 * share).toFixed(5),
      result,
    ].join("\t"),
  );
  return ["part\tstate\tlook\tsize\tdifferent %\tresult", ...lines, ""].join(
    "\n",
  );
}

/** The status a program ends with: 0 when every picture is the same, else 1. */
export function statusOf(compared: readonly Compared[]): 0 | 1 {
  return compared.every(({ result }) => result === "same") ? 0 : 1;
}
