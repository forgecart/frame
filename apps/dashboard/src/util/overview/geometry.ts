import type { DlWidgetSkeletonShape } from "../../type/overview/design-language.types.ts";

/**
 * The height of the body of a card, by its shape. The real body and the grey one
 * both read it here, so nothing moves when the content comes.
 */
export const WIDGET_BODY_HEIGHT: Record<DlWidgetSkeletonShape, string> = {
  chart: "260px",
  rank: "0.375rem",
  rows: "3.25rem",
  grid: "3.25rem",
  stack: "2.5rem",
  band: "2.75rem",
  strip: "1.25rem",
  /** How wide the ring is beside its lines. Above them, in a narrow card, it is 7rem by its class. */
  ring: "8.5rem",
};

/** How many rows a shape has when its card names no number. */
export const WIDGET_BODY_ROWS: Record<DlWidgetSkeletonShape, number> = {
  chart: 1,
  rank: 5,
  rows: 5,
  grid: 4,
  stack: 3,
  band: 2,
  strip: 1,
  /** The lines beside the ring. */
  ring: 3,
};
