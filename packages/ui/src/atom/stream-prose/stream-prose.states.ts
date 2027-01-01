import { createElement, type ReactElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import type { Cell, Piece } from "../../type/stream/piece.types.ts";
import { StreamPieces, StreamProse } from "./stream-prose.tsx";

const text = (words: string): Piece => ({ kind: "text", text: words });

const code = (words: string): Piece => ({ kind: "code", text: words });

const paragraph = (...pieces: Piece[]): Piece => ({
  kind: "paragraph",
  pieces,
});

const link = (words: string, href: string): Piece => ({
  kind: "link",
  href,
  title: null,
  pieces: [text(words)],
});

const cell = (align: Cell["align"], ...pieces: Piece[]): Cell => ({
  align,
  pieces,
});

/** A row of the table with one column left, one centre and one right. */
const row = (left: string, center: Piece[], right: string): Cell[] => [
  cell("left", text(left)),
  cell("center", ...center),
  cell("right", text(right)),
];

const everything: Piece[] = [
  { kind: "heading", level: 2, pieces: [text("What I changed")] },
  paragraph(
    text("The page has a "),
    { kind: "strong", pieces: [text("larger title")] },
    text(", a "),
    { kind: "em", pieces: [text("softer")] },
    text(" ground and "),
    { kind: "del", pieces: [text("two buttons")] },
    text(" one button. Its colour stands in "),
    code("--button"),
    text("."),
  ),
  {
    kind: "list",
    start: null,
    items: [
      [text("The title")],
      [
        text("The button"),
        {
          kind: "list",
          start: null,
          items: [[text("its colour")], [text("its words")]],
        },
      ],
      [text("The ground")],
    ],
  },
  {
    kind: "list",
    start: 3,
    items: [[text("Look at the page")], [text("Publish it")]],
  },
  {
    kind: "list",
    start: null,
    items: [
      [{ kind: "task", isDone: true }, text("Make the title larger")],
      [{ kind: "task", isDone: false }, text("Add our address")],
    ],
  },
  {
    kind: "quote",
    pieces: [paragraph(text("Nobody sees the page before you publish it."))],
  },
  {
    kind: "table",
    head: row("Part", [text("Look")], "Size"),
    rows: [
      row("Title", [text("dark")], "32"),
      row("Button", [text("green"), { kind: "break" }, text("round")], "16"),
      row("Ground", [text("light")], "8"),
    ],
  },
  {
    kind: "codeBlock",
    language: "css",
    text: ".title {\n  font-size: 2rem;\n}\n",
  },
  { kind: "rule" },
  paragraph(
    text("Open "),
    link("the page Home", "/dashboard"),
    text(" or look at "),
    link("an example", "https://shop.example/"),
    text("."),
  ),
];

/** The numbers from 1 to `count`. */
const upTo = (count: number) =>
  Array.from({ length: count }, (_, index) => index + 1);

const longTable: Piece[] = [
  {
    kind: "table",
    head: upTo(8).map((column) =>
      cell(null, text(`What stands here in column ${column}`)),
    ),
    rows: upTo(12).map((line) =>
      upTo(8).map((column) =>
        cell(null, text(`The words of row ${line} in column ${column}`)),
      ),
    ),
  },
];

/** Words that HTML or a format would be made of, if anything read them. */
const MARKS = '<b>bold</b> <img src="/none.png"> &amp; **stars**';

const asText: Piece[] = [
  paragraph(text(MARKS)),
  paragraph(code(MARKS)),
  { kind: "codeBlock", language: null, text: MARKS },
  {
    kind: "table",
    head: [cell(null, text("Words"))],
    rows: [[cell(null, text(MARKS))]],
  },
  paragraph(link(MARKS, "/dashboard")),
];

/** A text that would run a program twice and fetch two pictures, if anything drew the HTML in it. */
const HARMFUL = [
  "A script <script>window.ran = true</script> in a line.",
  '<img src="/none.png" onerror="window.ran = true">',
  "A picture: ![x](/seen.png)",
  "A link: [to a script](javascript:window.ran=true)",
].join("\n\n");

/** In a box that sets the size of the letters, as the box of an answer does. */
const stateOf = (
  name: string,
  part: ReactElement,
  noPicture?: boolean,
): PartState => ({
  name,
  noPicture,
  draw: () =>
    createElement(
      "div",
      { className: "text-base-content text-sm leading-6" },
      part,
    ),
});

const ofPieces = (pieces: readonly Piece[]) =>
  createElement(StreamPieces, { pieces, "data-testid": "stream-prose" });

const ofText = (source: string) =>
  createElement(StreamProse, { source, "data-testid": "stream-prose" });

export const states: PartState[] = [
  stateOf("everything", ofPieces(everything)),
  stateOf("long-table", ofPieces(longTable)),
  stateOf("as-text", ofPieces(asText), true),
  stateOf("read", ofText(HARMFUL), true),
];
