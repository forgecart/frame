/** What the empty box says of the last thing that was changed, with a check mark. */
export interface ChatConfirmation {
  readonly words: string;
}

/** The look of the chat composer, as the classes of its parts. */
export interface ChatComposerLook {
  /** The card. */
  readonly root: string;
  /** The box of what stands over the row, where the card is the row alone. */
  readonly over: string;
  /** The row of the box and its controls. */
  readonly row: string;
  readonly box: string;
  /** Words that lie over the box: the box's own type, wrap and padding, so they stand where the box draws its own. */
  readonly mirror: string;
  readonly stop: string;
  readonly stopIcon: string;
  readonly send: string;
  readonly sendIcon: string;
}
