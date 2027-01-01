// How a picture of the sheet or of a page of the dashboard is taken, and how two of them are compared.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import type { Browser, Page } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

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

/** What a picture shows. */
interface Shown {
  /** `<part>/<state>`: the names of its pictures begin with the two. */
  readonly state: string;
  /** It has a picture in the size of a tablet too. */
  readonly wholePage: boolean;
  /** The address of a page of the dashboard itself. A state of the sheet has none. */
  readonly path?: string;
}

/** The pages of the dashboard itself, beside the states of the sheet. */
const PAGES: readonly Shown[] = [
  { state: "dashboard/home", wholePage: false, path: "/dashboard" },
];

/** Pictures by their names, `<part>--<state>--<look>--<size>`. */
export type Pictures = ReadonlyMap<string, Buffer>;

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

/**
 * Takes the pictures of the sheet and of the dashboard at `address`, with `parts` of these parts alone:
 * at one fixed time, without motion, and each once the look and the typeface are there.
 */
export async function takePictures(
  browser: Browser,
  address: string,
  parts: readonly string[] = [],
): Promise<Pictures> {
  const states = await statesOf(browser, address, parts);
  const taken = new Map<string, Buffer>();

  async function takeAll(look: Look, size: Size) {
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
    // The clock stands still, or what goes away after its time would be gone.
    await page.clock.install({ time: NOW - 60_000 });
    await page.clock.pauseAt(NOW);
    for (const { state, wholePage, path } of states) {
      if (size === "tablet" && !wholePage) continue;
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
      // A page painted in several steps has now and then a pixel of a slightly other shade: it goes and is painted at once.
      const focused = await page.evaluateHandle(() => {
        const { activeElement } = document;
        document.documentElement.style.display = "none";
        return activeElement;
      });
      await page.screenshot();
      await focused.evaluate((element) => {
        document.documentElement.style.display = "";
        // What is out of sight loses the keyboard, and with it the ring that shows it.
        if (element instanceof HTMLElement)
          element.focus({ preventScroll: true });
      });
      taken.set(
        [...state.split("/"), look, size].join("--"),
        await pictureAtRest(page, state),
      );
    }
    await page.close();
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

/** What became of one picture beside the one of the same name. */
export interface Compared {
  readonly name: string;
  readonly result: "same" | "different" | "missing";
  /** How many of the pixels are others, from 0 to 1; none where one of the two pictures is missing. */
  readonly share?: number;
  /** The earlier picture, the new one and what differs, side by side. */
  readonly pair?: Buffer;
}

/** Puts each new picture beside the earlier one of the same name. One that only one side has is missing. */
export function comparePictures(
  earlier: Pictures,
  taken: Pictures,
): Compared[] {
  const names = [...new Set([...taken.keys(), ...earlier.keys()])].sort();
  return names.map((name) => {
    const before = earlier.get(name);
    const now = taken.get(name);
    if (before === undefined || now === undefined)
      return { name, result: "missing" };
    return { name, ...compareTwo(PNG.sync.read(before), PNG.sync.read(now)) };
  });
}

function compareTwo(before: PNG, now: PNG): Omit<Compared, "name"> {
  const width = Math.max(before.width, now.width);
  const height = Math.max(before.height, now.height);
  const pair = new PNG({ width: 3 * width, height });
  PNG.bitblt(before, pair, 0, 0, before.width, before.height, 0, 0);
  PNG.bitblt(now, pair, 0, 0, now.width, now.height, width, 0);
  // Two sizes have no pixel in common.
  if (before.width !== now.width || before.height !== now.height)
    return { result: "different", share: 1, pair: PNG.sync.write(pair) };

  const difference = new PNG({ width, height });
  // How many pixels are others to the eye: a shade that is hardly another one, and the soft edge of a letter, do not count.
  const others = pixelmatch(
    before.data,
    now.data,
    difference.data,
    width,
    height,
    { threshold: 0.1 },
  );
  PNG.bitblt(difference, pair, 0, 0, width, height, 2 * width, 0);
  return {
    // A part covers little of its window: a leeway of a thousandth of all pixels would let a whole word change.
    result: others === 0 ? "same" : "different",
    share: others / (width * height),
    pair: PNG.sync.write(pair),
  };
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
