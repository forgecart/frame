import { createElement, Fragment, useState, type ChangeEvent } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { drawPicture, sourceOf } from "./picture-draw.ts";
import { PICTURE_STEPS, type PictureSource } from "./picture-fit.ts";

const wordsOf = (picture: PictureSource | null) =>
  picture === null
    ? "no picture"
    : `${picture.kind}, ${picture.width} x ${picture.height}, ${picture.bytes.length} bytes`;

/** A field for a file, and below it what is read of it and what its first step makes of it. */
function Tried() {
  const [lines, setLines] = useState<readonly string[]>([]);

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setLines([]);
    const source = await sourceOf(file);
    const drawn = source && (await drawPicture(source, PICTURE_STEPS[0]));
    // Read again, since what is drawn does not say its sides.
    const again =
      drawn && (await sourceOf(new Blob([new Uint8Array(drawn.bytes)])));
    setLines([`Read: ${wordsOf(source)}`, `Drawn: ${wordsOf(again)}`]);
  }

  return createElement(
    Fragment,
    null,
    createElement(
      "label",
      null,
      "File ",
      createElement("input", {
        type: "file",
        onChange: (event: ChangeEvent<HTMLInputElement>) => void read(event),
      }),
    ),
    lines.map((line) => createElement("p", { key: line }, line)),
  );
}

export const states: PartState[] = [
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
