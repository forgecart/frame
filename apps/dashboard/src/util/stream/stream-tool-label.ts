/** What a step reads in each of its four states, and the icon of its rail. */
export interface ToolWords {
  /** In flight — drawn with a trailing ellipsis. */
  readonly running: string;
  readonly done: string;
  readonly failed: string;
  readonly unfinished: string;
  /** The rail icon of a step that ended well — a full class literal. */
  readonly icon: string;
}

/**
 * What a call does once it came back well: it changes the shop's site, it changes something else in
 * the shop, or it shows the merchant something on their screen.
 */
export type ToolReach = "site" | "shop" | "screen";
