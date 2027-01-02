import assert from "node:assert/strict";
import { test } from "node:test";

import type { PictureKind } from "@frame/data/chat/picture-limits.ts";

import { fitPictures, type PictureSource } from "./picture-fit.ts";

const sourceOf = (
  length: number,
  { width = 2_000, height = 1_000, kind = "image/png" as PictureKind } = {},
): PictureSource => ({ kind, bytes: new Uint8Array(length), width, height });

/** Draws pictures with so many bytes, one after the other, and keeps what was asked. */
function pen(...lengths: number[]) {
  const asked: [PictureSource, number, number][] = [];
  return {
    asked,
    draw: (
      source: PictureSource,
      { side, quality }: { side: number; quality: number },
    ) => {
      asked.push([source, side, quality]);
      const bytes = new Uint8Array(lengths.shift() ?? 0);
      return Promise.resolve({ kind: "image/webp", bytes });
    },
  };
}

test("CPNL-0272 only what does not fit is made smaller, the largest first", async () => {
  const small = sourceOf(290_000);
  const large = sourceOf(300_000);
  const none = pen();
  const same = await fitPictures([small, large], none.draw);
  assert.equal(same?.[0].bytes, small.bytes);
  assert.equal(same?.[1].bytes, large.bytes);
  assert.equal(same?.[0].kind, "image/png");
  assert.deepEqual(none.asked, []);

  // One byte more, and the first step is not enough.
  const larger = sourceOf(300_001);
  const twice = pen(300_001, 200_000);
  const fitted = await fitPictures([small, larger], twice.draw);
  assert.equal(fitted?.[0].bytes, small.bytes);
  assert.equal(fitted?.[1].bytes.length, 200_000);
  assert.equal(fitted?.[1].kind, "image/webp");
  // Both times from the first bytes.
  assert.deepEqual(twice.asked, [
    [larger, 1_568, 0.85],
    [larger, 1_568, 0.7],
  ]);

  const wide = sourceOf(10, { width: 3_001 });
  const once = pen(10);
  await fitPictures([wide, sourceOf(10, { height: 3_000 })], once.draw);
  assert.deepEqual(once.asked, [[wide, 1_568, 0.85]]);
});

test("the one with the most bytes that has a step left takes the next one", async () => {
  const one = sourceOf(400_000);
  const other = sourceOf(390_000);
  const { asked, draw } = pen(380_000, 300_000, 290_000);
  const fitted = await fitPictures([one, other], draw);
  assert.deepEqual(
    fitted?.map(({ bytes }) => bytes.length),
    [290_000, 300_000],
  );
  assert.deepEqual(asked, [
    [one, 1_568, 0.85],
    [other, 1_568, 0.85],
    [one, 1_568, 0.7],
  ]);
});

test("after the last step a picture that is still too large does not fit", async () => {
  const stepsOf = async (source: PictureSource) => {
    const { asked, draw } = pen(...Array<number>(9).fill(600_000));
    assert.equal(await fitPictures([source], draw), null);
    return asked.map(([, side, quality]) => [side, quality]);
  };
  assert.deepEqual(await stepsOf(sourceOf(600_000)), [
    [1_568, 0.85],
    [1_568, 0.7],
    [1_568, 0.55],
    [1_176, 0.85],
    [1_176, 0.7],
    [1_176, 0.55],
  ]);
  // No side is made longer, and where the second side would change nothing its steps are left out.
  assert.deepEqual(
    await stepsOf(sourceOf(600_000, { width: 500, height: 900 })),
    [
      [900, 0.85],
      [900, 0.7],
      [900, 0.55],
    ],
  );
});

test("a GIF goes as it is or not at all", async () => {
  const gifOf = (length: number, width = 100) =>
    sourceOf(length, { kind: "image/gif", width });
  const none = pen();
  assert.equal(
    await fitPictures([gifOf(300_000), gifOf(300_000)], none.draw),
    null,
  );
  assert.equal(await fitPictures([gifOf(10, 3_001)], none.draw), null);
  assert.deepEqual(none.asked, []);

  // The other one makes room for it, though it is smaller.
  const gif = gifOf(400_000);
  const other = sourceOf(200_000);
  const { asked, draw } = pen(100_000);
  const fitted = await fitPictures([gif, other], draw);
  assert.equal(fitted?.[0].bytes, gif.bytes);
  assert.deepEqual(asked, [[other, 1_568, 0.85]]);
});
