/**
 * THE CHAT LINES' SPAN — where a line the merchant said, or the assistant
 * answered, stands across the feed: in the composer's own span, so the
 * question, the answer and the box read as one column. It is measured off the
 * seat rather than recomputed, so the two can never disagree.
 *
 * FROM `sm` UP. Below it the bar's buttons leave the box a span too narrow to
 * read an answer's table or a line of code in, so there a line takes the
 * feed's own width: the feed's template reads this span only from `sm`.
 *
 * A SEAT THAT DOES NOT FIT THE FEED, in the frames in which the two move, gives
 * the lines the feed's whole width: the conversation column is the span then.
 */

/** The horizontal edges of a laid-out box. */
export interface StreamEdges {
  readonly left: number;
  readonly right: number;
  readonly width: number;
}

/** Where the chat lines stand in the feed, in px from its inline start. */
export interface StreamSpan {
  readonly start: number;
  readonly width: number;
}

/** How far a seat may stand past the feed's edge and still count as inside it — sub-pixel layout. */
const EDGE_SLACK_PX = 1;

/** The seat's span in the feed's own coordinates, or `null` before either is laid out. */
export function readStreamSpan(
  feed: Element,
  seat: Element | null,
): StreamSpan | null {
  if (seat === null) return null;
  return streamSpanOf(
    feed.getBoundingClientRect(),
    seat.getBoundingClientRect(),
  );
}

/** The span for a feed and a seat: the seat's own while it stands inside the feed, the feed's whole width otherwise. */
export function streamSpanOf(
  own: StreamEdges,
  box: StreamEdges,
): StreamSpan | null {
  if (own.width === 0 || box.width === 0) return null;
  const inside =
    box.left >= own.left - EDGE_SLACK_PX &&
    box.right <= own.right + EDGE_SLACK_PX;
  if (!inside) return { start: 0, width: Math.round(own.width) };
  const start = Math.max(0, Math.round(box.left - own.left));
  return { start, width: Math.round(Math.min(box.width, own.width - start)) };
}

/** Two readings that place the lines on the same pixels. */
export function sameStreamSpan(
  a: StreamSpan | null,
  b: StreamSpan | null,
): boolean {
  return a?.start === b?.start && a?.width === b?.width;
}
