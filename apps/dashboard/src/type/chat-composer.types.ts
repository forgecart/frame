/** The look of the chat composer, as the classes of its parts. */
export interface ChatComposerLook {
  /** The card. */
  readonly root: string;
  /** The box of what stands over the row, where the card is the row alone. */
  readonly over: string;
  /** The row of the box and its controls. */
  readonly row: string;
  readonly box: string;
  readonly stop: string;
  readonly stopIcon: string;
  readonly send: string;
  readonly sendIcon: string;
}
