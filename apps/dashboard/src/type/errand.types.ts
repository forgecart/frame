/** Where the errand on the tab is: under way, done, or stopped by the person. */
export type ErrandMark = "working" | "done" | "stopped";

/** What the tab on the bar's edge shows of an errand: its mark, and one line of words. */
export interface ErrandTab {
  readonly mark: ErrandMark;
  readonly words: string;
}

/**
 * What an errand's end is for the person:
 *
 * - `quiet`: the assistant says that it is done, and `confirmation` says so in one line, or it did
 *   something and wrote nothing (`null`). Nothing opens;
 * - `speaks`: it has anything else to say, so the conversation opens, if it did not with the first words;
 * - `stopped`: the person stopped it;
 * - `silent`: nothing was done and nothing was said.
 */
export type ErrandEnd =
  | { readonly kind: "quiet"; readonly confirmation: string | null }
  | { readonly kind: "speaks" }
  | { readonly kind: "stopped" }
  | { readonly kind: "silent" };

/** The card over the bar: which question stands on it, by the id of its first line, and whether it is folded away. */
export interface ErrandCard {
  readonly first: string;
  readonly folded: boolean;
  /** It came up by itself with the first words, and the person has not used it since. */
  readonly untouched?: true;
}
