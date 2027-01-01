/**
 * The axis a scroll card scrolls its entries along: a column of cards scrolls
 * vertically, a bar of chips or sessions horizontally.
 */
export type ScrollCardAxis = "horizontal" | "vertical";

/**
 * A box's extent along a scroll card's axis, in viewport pixels: its top and
 * bottom on the vertical axis, its left and right on the horizontal one.
 */
export interface ScrollCardSpan {
  readonly start: number;
  readonly end: number;
}
