import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { PNG } from "pngjs";

import {
  comparePictures,
  cutPictures,
  pairPictures,
  readPictures,
  renewedOf,
  statusOf,
  tableOf,
  uncutPictures,
  writePictures,
  type Shot,
} from "./picture.ts";

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];

/** A white window of 100 by 100, or as wide as `width` says, with `marks` on it: the corner of each, its size and its colour. */
function windowWith(
  marks: readonly [
    left: number,
    top: number,
    width: number,
    height: number,
    colour: readonly number[],
  ][],
  width = 100,
): PNG {
  const picture = new PNG({ width, height: 100 });
  for (const [left, top, wide, high, colour] of [
    [0, 0, width, 100, WHITE] as const,
    ...marks,
  ])
    for (let y = top; y < top + high; y += 1)
      for (let x = left; x < left + wide; x += 1)
        picture.data.set(colour, 4 * (y * width + x));
  return picture;
}

/** A black button of 20 by 10 in a window. */
const buttonAt = (left: number, width = 100) =>
  windowWith([[left, 40, 20, 10, BLACK]], width);

const shotOf = (window: PNG, whole = false): Shot => ({
  window: PNG.sync.write(window),
  ground: windowWith([], window.width),
  whole,
});

/** What is kept of a window, and what becomes of it beside another one. */
const keptOf = (window: PNG) =>
  cutPictures(new Map([["button", shotOf(window)]]));
const resultOf = (kept: PNG, now: PNG) =>
  comparePictures(keptOf(kept), new Map([["button", shotOf(now)]]))[0]?.result;

test("DFND-0129 an equal picture is the same, one with a moved button different and one that is not there missing, and the last two end with status 1", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pictures-"));
  t.after(() => rmSync(folder, { recursive: true }));
  writePictures(
    folder,
    cutPictures(
      new Map([
        ["button--rest--light--phone", shotOf(buttonAt(10))],
        ["button--busy--light--phone", shotOf(buttonAt(10))],
        ["button--wide--light--phone", shotOf(buttonAt(90, 120))],
        ["button--gone--light--phone", shotOf(buttonAt(10))],
        ["toast--info--light--phone", shotOf(buttonAt(10))],
      ]),
    ),
  );
  const earlier = readPictures(folder, ["button"]);
  const taken = new Map([
    ["button--rest--light--phone", shotOf(buttonAt(10))],
    ["button--busy--light--phone", shotOf(buttonAt(15))],
    ["button--wide--light--phone", shotOf(buttonAt(10))],
    ["button--new--light--phone", shotOf(buttonAt(10))],
  ]);
  const compared = comparePictures(earlier, taken);
  assert.equal(
    tableOf(compared),
    [
      "part\tstate\tlook\tsize\tdifferent %\tresult",
      "button\tbusy\tlight\tphone\t1.00000\tdifferent",
      "button\tgone\tlight\tphone\t\tmissing",
      "button\tnew\tlight\tphone\t\tmissing",
      "button\trest\tlight\tphone\t0.00000\tsame",
      "button\twide\tlight\tphone\t100.00000\tdifferent",
      "",
    ].join("\n"),
  );

  const statusWith = (result: string) =>
    statusOf(compared.filter((one) => one.result === result));
  assert.equal(statusWith("same"), 0);
  assert.equal(statusWith("different"), 1);
  assert.equal(statusWith("missing"), 1);

  // The earlier picture, the new one and what differs stand side by side, each with both places of the button.
  const pairs = pairPictures(earlier, taken);
  assert.deepEqual(
    [...pairs.keys()],
    ["button--rest--light--phone", "button--busy--light--phone"],
  );
  const busy = pairs.get("button--busy--light--phone") ?? Buffer.alloc(0);
  const { width, height } = PNG.sync.read(busy);
  assert.deepEqual([width, height], [3 * 59, 58]);
});

test("a picture shows all that the part draws, with 24 px of the page around it where the window has them", () => {
  const faint = [254, 255, 255, 255];
  const picture = keptOf(
    windowWith([
      [40, 40, 10, 10, BLACK],
      // The last of its shadow.
      [48, 52, 4, 1, faint],
      // What opened far from it.
      [84, 30, 2, 2, BLACK],
    ]),
  ).get("button");
  assert.ok(picture);
  const { width, height, data } = PNG.sync.read(picture);
  // From 40 - 24 to the edge of the window, and from 30 - 24 to 53 + 24.
  assert.deepEqual([width, height], [84, 71]);
  const colourAt = (x: number, y: number) => [
    ...data.subarray(4 * (y * width + x), 4 * (y * width + x) + 4),
  ];
  assert.deepEqual(colourAt(24, 34), BLACK);
  assert.deepEqual(colourAt(23, 34), WHITE);
  assert.deepEqual(colourAt(32, 46), faint);
});

test("a part that looks the same one pixel further on is different, and so is one that lost a shadow or draws something beyond its picture", () => {
  const shadow = [30, 50, 20, 4, [200, 200, 200, 255]] as const;
  const button = [30, 40, 20, 10, BLACK] as const;
  const kept = windowWith([[...button], [...shadow]]);
  assert.equal(resultOf(kept, kept), "same");
  assert.equal(
    resultOf(
      kept,
      windowWith([
        [31, 40, 20, 10, BLACK],
        [31, 50, 20, 4, shadow[4]],
      ]),
    ),
    "different",
  );
  assert.equal(resultOf(kept, windowWith([[...button]])), "different");
  assert.equal(
    resultOf(
      kept,
      windowWith([[...button], [...shadow], [97, 97, 2, 2, BLACK]]),
    ),
    "different",
  );
});

test("what has its place in the window keeps the whole window, and a whole window with a smaller part is named", () => {
  const button = shotOf(buttonAt(10));
  const message = shotOf(buttonAt(70), true);
  const empty = shotOf(windowWith([]));
  const taken = new Map([
    ["button", button],
    ["empty", empty],
    ["toast", message],
  ]);
  const cut = cutPictures(taken);
  assert.equal(cut.get("toast"), message.window);
  assert.equal(cut.get("empty"), empty.window);
  assert.deepEqual(uncutPictures(cut, taken), []);

  const windows = new Map(
    [...taken].map(([name, { window }]) => [name, window]),
  );
  assert.deepEqual(uncutPictures(windows, taken), ["button"]);
  // It is compared all the same.
  assert.equal(statusOf(comparePictures(windows, taken)), 0);
});

test("a picture is kept anew for every other pixel, also for a colour that the comparison lets pass, and else stays", () => {
  const buttonOf = (colour: readonly number[]) =>
    shotOf(windowWith([[10, 40, 20, 10, colour]]));
  const kept = new Map([
    ...cutPictures(
      new Map([
        ["same", buttonOf(BLACK)],
        ["a little lighter", buttonOf(BLACK)],
      ]),
    ),
    ["a whole window", buttonOf(BLACK).window] as const,
  ]);
  const taken = new Map([
    ["same", buttonOf(BLACK)],
    ["a little lighter", buttonOf([20, 20, 20, 255])],
    ["a whole window", buttonOf(BLACK)],
    ["new", buttonOf(BLACK)],
  ]);
  assert.equal(
    comparePictures(kept, taken).find(({ name }) => name.startsWith("a little"))
      ?.result,
    "same",
  );
  assert.deepEqual([...renewedOf(kept, taken).keys()].sort(), [
    "a little lighter",
    "a whole window",
    "new",
  ]);
});
