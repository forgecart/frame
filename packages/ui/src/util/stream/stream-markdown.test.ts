import assert from "node:assert/strict";
import { test } from "node:test";

import type { Cell, Piece } from "../../type/stream/piece.types.ts";
import { SIGN_NAMES } from "./sign-names.ts";
import { addressOf, piecesOf, readEntities } from "./stream-markdown.ts";

const text = (words: string): Piece => ({ kind: "text", text: words });

const code = (words: string): Piece => ({ kind: "code", text: words });

const strong = (...pieces: Piece[]): Piece => ({ kind: "strong", pieces });

const paragraph = (...pieces: Piece[]): Piece => ({
  kind: "paragraph",
  pieces,
});

const link = (href: string, ...pieces: Piece[]): Piece => ({
  kind: "link",
  href,
  title: null,
  pieces,
});

const list = (start: number | null, ...items: Piece[][]): Piece => ({
  kind: "list",
  start,
  items,
});

const codeBlock = (language: string | null, words: string): Piece => ({
  kind: "codeBlock",
  language,
  text: words,
});

const cell = (align: Cell["align"], ...pieces: Piece[]): Cell => ({
  align,
  pieces,
});

const lineBreak: Piece = { kind: "break" };
const done: Piece = { kind: "task", isDone: true };
const toDo: Piece = { kind: "task", isDone: false };

/** What is read, what was written, and its pieces. */
type Case = readonly [string, string, readonly Piece[]];

function readsEach(cases: readonly Case[]) {
  for (const [what, source, pieces] of cases)
    assert.deepEqual(piecesOf(source), pieces, what);
}

test("CPNL-0101 each kind of a formatted text is read as its own piece, a list with its first number and a table with its sides", () => {
  readsEach([
    [
      "a heading",
      "## Waiting to ship",
      [{ kind: "heading", level: 2, pieces: [text("Waiting to ship")] }],
    ],
    [
      "paragraphs",
      "One.\n\nTwo.",
      [paragraph(text("One.")), paragraph(text("Two."))],
    ],
    [
      "strong, soft and code",
      "**Bold**, *soft* and `code`.",
      [
        paragraph(
          strong(text("Bold")),
          text(", "),
          { kind: "em", pieces: [text("soft")] },
          text(" and "),
          code("code"),
          text("."),
        ),
      ],
    ],
    [
      "struck words",
      "~~old~~ new",
      [paragraph({ kind: "del", pieces: [text("old")] }, text(" new"))],
    ],
    [
      "a numbered list",
      "1. First\n2. Second",
      [list(1, [text("First")], [text("Second")])],
    ],
    ["a list from a later number", "3. First", [list(3, [text("First")])]],
    [
      "a list in a list",
      "- One\n  - Two",
      [list(null, [text("One"), list(null, [text("Two")])])],
    ],
    [
      "a quote",
      "> Careful.",
      [{ kind: "quote", pieces: [paragraph(text("Careful."))] }],
    ],
    [
      "a fenced block, named by its language",
      "```graphql\nquery { orders }\n```",
      [codeBlock("graphql", "query { orders }\n")],
    ],
    [
      "a fenced block, named by the first word behind its signs",
      "```js title\nrun();\n```",
      [codeBlock("js", "run();\n")],
    ],
    [
      "a fenced block without a name and with empty lines at its end",
      "```\nrun();\n\n\n```",
      [codeBlock(null, "run();\n")],
    ],
    [
      "a line between two paragraphs",
      "One.\n\n---\n\nTwo.",
      [paragraph(text("One.")), { kind: "rule" }, paragraph(text("Two."))],
    ],
    [
      "a line that the answer broke",
      "One line\nand the next.",
      [paragraph(text("One line"), lineBreak, text("and the next."))],
    ],
    ["an answer that says nothing", "", []],
    [
      "a table, and how its columns are aligned",
      "| Order | Total |\n| :-- | --: |\n| #1 | 10 |",
      [
        {
          kind: "table",
          head: [cell("left", text("Order")), cell("right", text("Total"))],
          rows: [[cell("left", text("#1")), cell("right", text("10"))]],
        },
      ],
    ],
    [
      "a cell that holds two lines",
      "| A |\n| --- |\n| one<br>two |",
      [
        {
          kind: "table",
          head: [cell(null, text("A"))],
          rows: [[cell(null, text("one"), lineBreak, text("two"))]],
        },
      ],
    ],
    [
      "a ticked task and an open one",
      "- [x] Packed\n- [ ] Shipped",
      [list(null, [done, text("Packed")], [toDo, text("Shipped")])],
    ],
    [
      "the same with an empty line between the two",
      "- [x] Packed\n\n- [ ] Shipped",
      [
        list(
          null,
          [paragraph(done, text("Packed"))],
          [paragraph(toDo, text("Shipped"))],
        ),
      ],
    ],
  ]);
});

test("CPNL-0102 HTML in an answer is text, and a line break is the one tag that counts", () => {
  readsEach([
    [
      "a tag inside a line",
      "Hi <script>alert(1)</script> there",
      [
        paragraph(
          text("Hi "),
          text("<script>"),
          text("alert(1)"),
          text("</script>"),
          text(" there"),
        ),
      ],
    ],
    [
      "a block of its own, its handler with it",
      '<div onclick="x()">box</div>',
      [paragraph(text('<div onclick="x()">box</div>'))],
    ],
    [
      "a block between two others, without the blanks around it",
      "One.\n\n<div>\n&amp;\n</div>\n\nTwo.",
      [
        paragraph(text("One.")),
        paragraph(text("<div>\n&amp;\n</div>")),
        paragraph(text("Two.")),
      ],
    ],
    ["a tag in inline code", "`<b>`", [paragraph(code("<b>"))]],
    [
      "a tag in a fenced block",
      "```html\n<b>bold</b>\n```",
      [codeBlock("html", "<b>bold</b>\n")],
    ],
    [
      "a line break, in either spelling",
      "a<br>b and c<br/>d",
      [paragraph(text("a"), lineBreak, text("b and c"), lineBreak, text("d"))],
    ],
    [
      "a line break in large letters and with a blank",
      "a<BR />b",
      [paragraph(text("a"), lineBreak, text("b"))],
    ],
    [
      "a line break on a line of its own",
      "<br>\n\na",
      [lineBreak, paragraph(text("a"))],
    ],
  ]);
});

test("CPNL-0104 a link leads to the web, a mail address or a page of this dashboard, and every other leaves its words", () => {
  for (const href of [
    "https://shop.example/orders",
    "mailto:hello@shop.example",
    "/orders?state=waiting",
  ]) {
    assert.equal(addressOf(href), href);
    readsEach([
      [href, `[Open](${href})`, [paragraph(link(href, text("Open")))]],
    ]);
  }

  for (const href of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<b>x</b>",
    "orders/1",
    "//other.example/a",
    "/\\other.example",
  ]) {
    assert.equal(addressOf(href), null, href);
    readsEach([[href, `[Open](${href})`, [paragraph(text("Open"))]]]);
  }

  readsEach([
    [
      "the format of the words it links",
      "[**All** orders](https://shop.example/orders)",
      [
        paragraph(
          link(
            "https://shop.example/orders",
            strong(text("All")),
            text(" orders"),
          ),
        ),
      ],
    ],
    [
      "a title",
      '[q](https://shop.example/ "say \\"hi\\"")',
      [
        paragraph({
          kind: "link",
          href: "https://shop.example/",
          title: 'say "hi"',
          pieces: [text("q")],
        }),
      ],
    ],
    [
      "quotation marks in an address",
      '[q](https://shop.example/?a="b")',
      [paragraph(link('https://shop.example/?a="b"', text("q")))],
    ],
    [
      "an address written bare",
      "See https://shop.example/a?b=1&c=2 now",
      [
        paragraph(
          text("See "),
          link(
            "https://shop.example/a?b=1&c=2",
            text("https://shop.example/a?b=1&c=2"),
          ),
          text(" now"),
        ),
      ],
    ],
    [
      "an address in the words of another link",
      "[See <https://other.example>](https://shop.example/)",
      [
        paragraph(
          link(
            "https://shop.example/",
            text("See "),
            text("https://other.example"),
          ),
        ),
      ],
    ],
  ]);
});

test("an address that a browser would read otherwise than it is written is no link", () => {
  for (const href of [
    "/\t/other.example",
    "/\n/other.example",
    "/\r/other.example",
    "/ /other.example",
    "https://shop.example/ ",
    "/\u007f/other.example",
    "/products/\u0000mug",
  ])
    assert.equal(addressOf(href), null, JSON.stringify(href));

  for (const href of [
    "/products/mug",
    'https://shop.example/?a="b"',
    "mailto:hello@shop.example",
  ])
    assert.equal(addressOf(href), href);

  readsEach([
    [
      "a tab between two slashes",
      "[Open](</\t/other.example>)",
      [paragraph(text("Open"))],
    ],
    [
      "a blank between two slashes",
      "[Open](</ /other.example>)",
      [paragraph(text("Open"))],
    ],
    [
      "a picture with a tab in its address",
      "![A chart](</\t/other.example>)",
      [paragraph(text("A chart"))],
    ],
  ]);
});

test("CPNL-0105 a picture is a link to itself, and in a link only its words", () => {
  const chart = "https://shop.example/chart.png";
  const mug = "https://shop.example/products/mug";
  readsEach([
    [
      "with a description",
      `![A chart](${chart})`,
      [paragraph(link(chart, text("A chart")))],
    ],
    [
      "without a description",
      `![](${chart})`,
      [paragraph(link(chart, text(chart)))],
    ],
    [
      "a picture an answer may not lead to",
      "![pic](data:image/png;base64,AAAA)",
      [paragraph(text("pic"))],
    ],
    [
      "in a link",
      `[![Blue mug](${chart})](${mug})`,
      [paragraph(link(mug, text("Blue mug")))],
    ],
    [
      "in a link, in bold",
      `[**![Blue mug](${chart}) now**](${mug})`,
      [paragraph(link(mug, strong(text("Blue mug"), text(" now"))))],
    ],
    [
      "in a link that leads nowhere",
      `[![Blue mug](${chart})](javascript:alert(1))`,
      [paragraph(text("Blue mug"))],
    ],
  ]);
});

test("each name of a sign is read once in a running text and never in code", () => {
  readsEach([
    [
      "names and numbers",
      "Tom &amp; Jerry &#8364; &#x20AC; &copy;",
      [paragraph(text("Tom & Jerry € € ©"))],
    ],
    [
      "each of the six",
      "&amp;&lt;&gt;&quot;&#39;&nbsp;.",
      [paragraph(text("&<>\"' ."))],
    ],
    [
      "names of other signs, in large and in small letters",
      "&copy; &euro; &hellip; &Auml; &auml; &apos;",
      [paragraph(text("© € … Ä ä '"))],
    ],
    [
      "what is no name",
      "&nosuch; &copy &COPY; &constructor;",
      [paragraph(text("&nosuch; &copy &COPY; &constructor;"))],
    ],
    [
      "names in code in a line",
      "`&copy; &Auml;`",
      [paragraph(code("&copy; &Auml;"))],
    ],
    [
      "names in a block of code",
      "```\n&copy; &Auml;\n```",
      [codeBlock(null, "&copy; &Auml;\n")],
    ],
    ["the name of a name", "&amp;lt;", [paragraph(text("&lt;"))]],
    ["code in a line", "`&amp;`", [paragraph(code("&amp;"))]],
    ["a block of code", "```\n&amp;\n```", [codeBlock(null, "&amp;\n")]],
    [
      "the words of a picture",
      "![Tom &amp; Jerry](/tom.png)",
      [paragraph(link("/tom.png", text("Tom & Jerry")))],
    ],
  ]);

  const signs = Object.entries(SIGN_NAMES);
  assert.equal(signs.length, 253);
  for (const [name, sign] of signs) {
    assert.equal(sign.length, 1, name);
    readsEach([[name, `a&${name};b`, [paragraph(text(`a${sign}b`))]]]);
  }
});

test("where an answer is one line of words, only the few names are read", () => {
  assert.equal(
    readEntities("&amp;&lt;&gt;&quot;&#39;&nbsp;. &copy; &apos;"),
    "&<>\"' . &copy; &apos;",
  );
});

test("CPNL-0107 a text of a depth that nobody writes does no harm", () => {
  let pieces = piecesOf(`${">".repeat(200)} word`);
  let quotes = 0;
  for (;;) {
    assert.equal(pieces.length, 1);
    const [piece] = pieces;
    if (piece.kind !== "quote") break;
    quotes += 1;
    pieces = piece.pieces;
  }
  assert.equal(quotes, 50);
  assert.deepEqual(pieces, [text(`${">".repeat(150)} word`)]);

  const deepest = `${">".repeat(3_000)} word`;
  assert.deepEqual(piecesOf(deepest), [paragraph(text(deepest))]);
});
