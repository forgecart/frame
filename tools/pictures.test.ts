import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { PNG } from "pngjs";

import {
  comparePictures,
  readPictures,
  statusOf,
  tableOf,
  writePictures,
} from "./picture.ts";

/** A white window of 100 by 100 with a black button of 20 by 10 at `left`. */
function windowWithButton(left: number, width = 100): Buffer {
  const picture = new PNG({ width, height: 100 });
  picture.data.fill(255);
  for (let y = 40; y < 50; y += 1)
    for (let x = left; x < left + 20; x += 1)
      picture.data.set([0, 0, 0, 255], 4 * (y * width + x));
  return PNG.sync.write(picture);
}

test("DFND-0129 an equal picture is the same, one with a moved button different and one that is not there missing, and the last two end with status 1", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pictures-"));
  t.after(() => rmSync(folder, { recursive: true }));
  writePictures(
    folder,
    new Map([
      ["button--rest--light--phone", windowWithButton(10)],
      ["button--busy--light--phone", windowWithButton(10)],
      ["button--wide--light--phone", windowWithButton(10, 120)],
      ["button--gone--light--phone", windowWithButton(10)],
      ["toast--info--light--phone", windowWithButton(10)],
    ]),
  );
  const compared = comparePictures(
    readPictures(folder, ["button"]),
    new Map([
      ["button--rest--light--phone", windowWithButton(10)],
      ["button--busy--light--phone", windowWithButton(15)],
      ["button--wide--light--phone", windowWithButton(10)],
      ["button--new--light--phone", windowWithButton(10)],
    ]),
  );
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

  // The earlier picture, the new one and what differs stand side by side.
  const busy = compared.find(({ name }) => name.includes("busy"));
  const pair = PNG.sync.read(busy?.pair ?? Buffer.alloc(0));
  assert.deepEqual([pair.width, pair.height], [300, 100]);
});
