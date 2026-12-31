/** The colours that tell the things on the canvas apart. Their values are `MARK_COLOURS`. */
export type EditorMarkColour =
  "pink" | "blue" | "green" | "violet" | "petrol" | "brown";

/** What tells one thing on the canvas from the others, there and in the chat. */
export interface EditorMark {
  readonly colour: EditorMarkColour;
  /** Its thread's number; `null` while it has no thread. */
  readonly number: number | null;
}

/** The mark of a thread. It is given once and stays: no other thread that opens or closes changes it. */
export interface EditorThreadMark extends EditorMark {
  readonly number: number;
}

/** Something that wears a colour, and the page it is on. */
export interface EditorMarkWearer {
  readonly colour: EditorMarkColour;
  readonly pageUrl: string | null;
}

/** What a frame on the page says of the thing in it: the pointer is on it, it is selected, it has a thread. */
export type EditorOutlineLook = "hovered" | "picked" | "thread";

/**
 * How a thing fills its box, which tells where a sign hides the least of it:
 *
 * - `words`: a heading, a text, a painted area. There is something to read in every corner;
 * - `row`: an icon, a picture, a swatch, a size. There is no word on it, and small ones stand
 *   side by side in rows;
 * - `block`: a part of the page that holds others, a field, a link or a button with words on it;
 * - `line`: a place between two sections. It is as flat as a line, and its sign stands in the middle of it.
 */
export type EditorMarkShape = "words" | "row" | "block" | "line";
