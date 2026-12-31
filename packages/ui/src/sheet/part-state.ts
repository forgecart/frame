import type { ReactNode } from "react";

/**
 * One look of a part, for example a button that is busy. A part has a file
 * `<name>.states.ts` beside it with `export const states: PartState[]`, and the
 * sheet of the dashboard, `/parts`, finds it by that name.
 */
export interface PartState {
  /** Small letters with hyphens: it stands in the address and in the name of the picture. */
  readonly name: string;
  readonly draw: () => ReactNode;
  /** It fills the window as a page does, so it has a picture in the size of a tablet too. */
  readonly wholePage?: boolean;
  /** It is there to be tried and has no look of its own, for example a page that waits for its data: no picture is taken. */
  readonly noPicture?: boolean;
}
