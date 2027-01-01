/** What the strip over the box renders: why the first message waits, as a whole sentence. */
export interface ChatActivityStripView {
  readonly kind: "waiting";
  readonly text: string;
}
