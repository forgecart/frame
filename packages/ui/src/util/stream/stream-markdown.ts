import { Marked, type MarkedToken, type Token, type Tokens } from "marked";

import type { Cell, Piece } from "../../type/stream/piece.types.ts";
import { SIGN_NAMES } from "./sign-names.ts";

/** Where a link in an answer may lead: the web, a mail address, or a page of this origin. */
const SAFE_HREF = /^(?:https?:|mailto:|\/(?!\/))/i;

/** The one tag an answer may write: a line break, which is how a table cell holds two lines. */
const LINE_BREAK = /^<br\s*\/?>$/i;

/** How many steps the reader goes down into a text. What lies deeper stands there as it was written. */
const DEEPEST = 50;

/** Every name of a sign, as an answer on the page may write it. */
const EVERY_NAME = /&(#39|[a-z][a-z0-9]*);/gi;

/** The few names that are read where an answer is no more than one line of words. */
const FEW_NAMES = /&(amp|lt|gt|quot|#39|nbsp);/g;

const answers = new Marked({ gfm: true, breaks: true });

/**
 * THE ANSWER'S MARKDOWN, AS PIECES. Every piece is one of markdown's own: what
 * the model writes as raw HTML is read as text, a link leads only where
 * {@link addressOf} allows, and a picture is its link and is never fetched.
 * Inside a link it is that link's words, so no link ever holds another.
 *
 * A text that the reader cannot bear is one paragraph, as it was written.
 */
export function piecesOf(source: string): readonly Piece[] {
  let tokens: readonly Token[];
  try {
    tokens = answers.lexer(source);
  } catch {
    return [{ kind: "paragraph", pieces: [text(source)] }];
  }
  return piecesIn(tokens, 0, false);
}

/**
 * The address of a link as it was written, or null when it is not one an answer
 * may lead to. A browser reads a backslash as a slash, so `/\` begins an address
 * of another origin. It takes a tab and a line break out before it reads, so a
 * slash, a tab and a slash begin one too.
 */
export function addressOf(href: string): string | null {
  return SAFE_HREF.test(href) && !href.includes("\\") && !hasGap(href)
    ? href
    : null;
}

/** Whether a blank, a character below it or the character 127 stands in an address. */
function hasGap(href: string): boolean {
  return Array.from(href).some((sign) => sign <= " " || sign === "\u007f");
}

/**
 * The signs that markdown's reader leaves as names, as signs again. A name that
 * {@link SIGN_NAMES} does not have stays as it was written. Without `names` only
 * the few are read.
 */
export function readEntities(text: string, names = FEW_NAMES): string {
  return text.replace(names, (written: string, name: string) => {
    if (name === "#39") return "'";
    return Object.hasOwn(SIGN_NAMES, name) ? SIGN_NAMES[name] : written;
  });
}

function text(words: string): Piece {
  return { kind: "text", text: words };
}

/** The pieces of some tokens that stand `depth` steps down, in a link or not. */
function piecesIn(
  tokens: readonly Token[],
  depth: number,
  isInLink: boolean,
): readonly Piece[] {
  if (depth < DEEPEST)
    return tokens.flatMap((token) =>
      piecesOfToken(token as MarkedToken, depth + 1, isInLink),
    );
  const rest = tokens.map(({ raw }) => raw).join("");
  return rest === "" ? [] : [text(rest)];
}

/** What becomes of one token. `depth` is where the tokens in it stand. */
function piecesOfToken(
  token: MarkedToken,
  depth: number,
  isInLink: boolean,
): readonly Piece[] {
  const inside = (tokens: readonly Token[]) =>
    piecesIn(tokens, depth, isInLink);
  const cellOf = ({ align, tokens }: Tokens.TableCell): Cell => ({
    align,
    pieces: inside(tokens),
  });

  switch (token.type) {
    case "space":
    case "def":
      return [];
    case "heading": {
      const level = token.depth as 1 | 2 | 3 | 4 | 5 | 6;
      return [{ kind: "heading", level, pieces: inside(token.tokens) }];
    }
    case "paragraph":
    case "strong":
    case "em":
    case "del":
      return [{ kind: token.type, pieces: inside(token.tokens) }];
    case "blockquote":
      return [{ kind: "quote", pieces: inside(token.tokens) }];
    case "hr":
      return [{ kind: "rule" }];
    case "br":
      return [{ kind: "break" }];
    case "codespan":
      return [{ kind: "code", text: token.text }];
    case "code":
      return [
        {
          kind: "codeBlock",
          text: token.text.replace(/\n*$/, "\n"),
          language: token.lang?.trim().match(/^\S+/)?.[0] ?? null,
        },
      ];
    case "list":
      return [
        {
          kind: "list",
          start: token.ordered ? Number(token.start) : null,
          items: token.items.map(({ tokens }) => inside(tokens)),
        },
      ];
    case "checkbox":
      return [{ kind: "task", isDone: token.checked }];
    case "table":
      return [
        {
          kind: "table",
          head: token.header.map(cellOf),
          rows: token.rows.map((cells) => cells.map(cellOf)),
        },
      ];
    case "html": {
      const words = token.text.trim();
      if (LINE_BREAK.test(words)) return [{ kind: "break" }];
      return token.block
        ? [{ kind: "paragraph", pieces: [text(words)] }]
        : [text(token.text)];
    }
    case "link": {
      const pieces = piecesIn(token.tokens, depth, true);
      return isInLink ? pieces : linkTo(token, pieces);
    }
    case "image": {
      const pieces = [text(readEntities(pictureWords(token), EVERY_NAME))];
      return isInLink ? pieces : linkTo(token, pieces);
    }
    case "text":
      return token.tokens === undefined
        ? [text(readEntities(token.text, EVERY_NAME))]
        : inside(token.tokens);
    case "escape":
      return [text(token.text)];
    default:
      return [text(token.raw)];
  }
}

/** A picture in words: what it is said to show, else its address. */
function pictureWords({ text, href }: Tokens.Image): string {
  return text === "" ? href : text;
}

/** A link, or only its words when its address is not one an answer may lead to. */
function linkTo(
  { href, title }: Tokens.Link | Tokens.Image,
  pieces: readonly Piece[],
): readonly Piece[] {
  const address = addressOf(href);
  return address === null
    ? pieces
    : [{ kind: "link", href: address, title: title ?? null, pieces }];
}
