import {
  STREAM_BAR_ACTIONS,
  findBarActions,
  holdsClippedLayer,
  movesBarActions,
  returnBarActions,
  seatBarActions,
  widestDrawn,
} from "@frame/ui/util/stream/stream-bar-actions.ts";

/** The row's mark while the page's own buttons are in its seat. */
const ACTIONS_SEATED = "data-stream-bar-seated";

/**
 * ONE TITLE BAR'S SEAT, KEPT — which of its page's marked wrappers
 * (`stream-bar-actions.ts`) is in the bar, for as long as the bar is drawn.
 *
 * The bar tells it two things: that it is drawn ({@link fill}) or not
 * ({@link empty}). Filled, the seat holds the first marked wrapper of the page
 * that draws something, and whatever it held before is home; emptied, it holds
 * nothing. The row is marked `data-stream-bar-seated` exactly while the seat
 * holds a wrapper — BEFORE the wrapper moves in, so the buttons land in a drawn
 * seat and a focused one keeps the keyboard, and unmarked AFTER it has gone
 * home, for the same reason.
 *
 * THE WRAPPERS IT SENT HOME while the bar stayed are not taken straight back.
 * One is sent home when it draws nothing any more — its page emptied it — and
 * that page may also hide its buttons by a rule that reads the page AROUND them
 * (a container the page declares): such a wrapper draws at home and not in the
 * seat, and would be fetched and sent back for ever. One is sent home, too,
 * when the bar cannot show it ({@link decline}): the row has no room for it
 * but by scrolling, and it cannot be scrolled ({@link scrollsIn}). So a wrapper
 * sent home is left there until its own content changes ({@link heard}), the
 * row's width does ({@link reconsider}), or the bar next comes. Only a wrapper
 * that is still its page's is remembered: one the page destroyed or unmarked
 * cannot be found again as it is, and is not held on to.
 *
 * The seated wrapper's own box is watched: a label that grows or a button that
 * comes changes the room the bar's pill has, and the bar is told (`resized`).
 */
export class StreamBarSeat {
  /** The page's actions element while it is in the seat — `null` while it is home. */
  private seated: HTMLElement | null = null;

  private readonly sentHome = new Set<HTMLElement>();

  private readonly sized: ResizeObserver | null;

  private readonly row: HTMLElement;

  constructor(row: HTMLElement, resized: () => void) {
    this.row = row;
    this.sized =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(resized);
  }

  /** The bar is drawn: the actions `page` marks, read under the turn's `heading`, are in `seat`. */
  fill(seat: HTMLElement, page: Element, heading: Element): void {
    const next = findBarActions(page, heading, this.sentHome);
    const held = this.seated;
    if (held !== null && held !== next) this.sendHome(held);
    this.seated = next;
    this.row.toggleAttribute(ACTIONS_SEATED, next !== null);
    if (next === null) return;
    seatBarActions(next, seat);
    if (held !== next) this.sized?.observe(next);
  }

  /** The bar is not drawn: what the seat held is home, and every wrapper may be taken when the bar next comes. */
  empty(): void {
    this.sentHome.clear();
    const held = this.seated;
    if (held === null) return;
    this.seated = null;
    this.sized?.unobserve(held);
    returnBarActions(held);
    this.row.removeAttribute(ACTIONS_SEATED);
  }

  /**
   * What the bar's page and row just did. A wrapper sent home whose own content
   * changed may be taken again; the answer is whether the seat is to be looked
   * at again at all — a marked wrapper drawn, emptied, replaced or unmarked.
   */
  heard(records: readonly MutationRecord[]): boolean {
    for (const wrapper of Array.from(this.sentHome)) {
      if (records.some((record) => wrapper.contains(record.target)))
        this.sentHome.delete(wrapper);
    }
    return records.some(movesBarActions);
  }

  /**
   * The row's width changed: it decides what a page draws at it, so a wrapper
   * sent home is looked at again.
   */
  reconsider(): void {
    this.sentHome.clear();
  }

  /**
   * Whether what the seat holds can stand in a box that scrolls sideways and
   * shows `room` of it at a time. Two things cannot: a wrapper that carries a
   * layer drawn in place — the box would cut its menu off — and one whose
   * widest control is wider than the room, which no scroll ever shows whole.
   * More than a pixel wider, because the two widths are each rounded.
   */
  scrollsIn(room: number): boolean {
    const held = this.seated;
    return (
      held !== null && !holdsClippedLayer(held) && widestDrawn(held) - room <= 1
    );
  }

  /**
   * The bar cannot show what the seat holds: the buttons go back to their
   * header, where they are whole and their layers open over the page, and are
   * left there as every wrapper sent home is.
   */
  decline(): void {
    const held = this.seated;
    if (held === null) return;
    this.seated = null;
    this.sendHome(held);
    this.row.removeAttribute(ACTIONS_SEATED);
  }

  /**
   * The bar goes before its page does (the turn left the window): the buttons
   * are the page's, and go home with nothing left of the stay.
   */
  release(): void {
    this.sized?.disconnect();
    this.empty();
  }

  private sendHome(held: HTMLElement): void {
    this.sized?.unobserve(held);
    returnBarActions(held);
    if (held.isConnected && held.hasAttribute(STREAM_BAR_ACTIONS))
      this.sentHome.add(held);
  }
}
