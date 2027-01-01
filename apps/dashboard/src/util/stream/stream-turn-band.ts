/**
 * THE COMPACT TITLE PILL'S ROW, AS A PAGE'S BARS SEE IT.
 *
 * While a page turn's own title is scrolled above the column's top edge, the
 * turn's frame stands a compact title pill at the column's top-left
 * (`molecule/stream/stream-turn-band`). Two things tell the page's own sticky
 * bars about it:
 *
 * - the turn's context says the pill stands (`StreamTurnContext.titlePinned`),
 *   and the turn's article moves the line every bar pins to —
 *   `--fc-page-stick-top` — to the pill row's bottom edge, so a bar stands
 *   under the row and never over the pill;
 * - a bar whose controls SHARE the pill's row marks them with
 *   {@link STREAM_PILL_SHARE}.
 *
 * The title bar stops at nine tenths of its page and leaves with it. A bar that
 * stands in the row, or pinned right under it on the frosted bar, leaves with it
 * too: it moves its own pin line along the view timeline of the bar's run,
 * `--fc-stream-turn-run`, from where the run's foot meets the bar's
 * (`--fc-stream-turn-bar-foot`).
 */

/**
 * The attribute a bar marks the controls with that share the pill's row on a
 * page frame of `@md` and up — the range tabs and Refresh, gathered at the
 * right once pinned. Its value is the bar's state, `rest` or `pinned`: while a
 * sharer rests the pill waits (the row is still the bar's), and once it is
 * pinned the pill takes the row's free space beside it.
 */
export const STREAM_PILL_SHARE = "data-stream-pill-share";
