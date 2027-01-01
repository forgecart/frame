import { withinRange } from "./stream-scroll.ts";

/**
 * THE READER STAYS WHERE HE WAS WHILE THE COLUMN RESIZES.
 *
 * When the column gets narrower, every page breaks anew and gets higher, but the
 * column's `scrollTop` stays as it was. Measured with a column that went from
 * 1,624 to 487 px in one frame: a reader at the foot stood 2,618 px short of it,
 * and one in the middle was off by 2,603 px. The browser's own scroll anchoring
 * held nothing there, and it never holds an end.
 *
 * THE PLACE ({@link ColumnPlace}) is the END while the column stands within
 * {@link END_PX} of it and the feed draws no foot: a foot is the room of the last
 * landing and never the reader's end. Where the last page's top stands in the
 * view, that page is the place instead ({@link readsFromTop}). Else it is the
 * first entry whose top stands in the view. With the view inside one entry it is
 * the box at the view's top edge, found as the browser's scroll anchoring finds
 * it: in tree order, past what lies wholly above the edge and past what is
 * pinned, down to the deepest box at least {@link ROW_PX} tall. A letter inside a
 * row moves within it as the row wraps, by 24 px when measured. All boxes on the
 * way are kept, and the deepest one still drawn is held.
 *
 * A PRESS IS HIS PLACE: the deepest box at least {@link ROW_PX} tall round the
 * pointer, so the row he pressed, until he scrolls or the stream moves the
 * column. Measured without that, a pressed row slid 138 px down from under the
 * pointer when the column got narrower.
 *
 * INSIDE A TABLE IT IS THE CELL, whose top is its row's top. A cell aligns what
 * is in it, so a block there moves within the row whenever another cell wraps:
 * the row slid by 5.2 px when the block was held.
 *
 * ENTER AND SPACE ARE A PRESS on the control that has the focus
 * ({@link pressesControl}). Without that the row slid by 218 px.
 *
 * THE COLUMN LENDS THE ROOM A HELD PLACE NEEDS: when putting it back needs more
 * range than the conversation gives, the missing room ({@link roomFor}) is lent
 * as the feed's `margin-block-end`, which resizes no box that a `ResizeObserver`
 * reads. Without it a row that needed 56 px of a range of 16 landed 40 px too
 * low. The room is weighed anew at every report and every reading, and it is
 * gone as soon as it is not needed.
 *
 * EVERY RESIZE REPORT PUTS THE PLACE BACK ({@link ColumnKeep.resized}), after
 * layout and before paint, so no frame is painted with the reader moved. A resize
 * never picks the place again: picked between the two reports of one change, it
 * drifted by 20 px.
 *
 * A SCROLL IS NOTED, NEVER READ, IN ITS EVENT. Reading there forced the frame's
 * layout and took 7 to 15 ms. The event books one weigh for after its frame has
 * painted: the event then takes 0.2 ms at most and the weigh 2.8 ms. In an
 * animation frame the weigh would force the layout again, for 5 to 8 ms.
 *
 * THE READER'S OWN SCROLL ALWAYS STANDS. A report tells it from the browser's
 * moves by where the column stands ({@link keepVerdict}), and then does not take
 * him back: at the end he saw the new end is held, and anywhere else his place is
 * read where he stands.
 *
 * THE STREAM'S OWN MOVES WIN: while a glide moves the column or a landing holds
 * its line, and when an entry came or went, the keeper writes nothing and reads
 * the place where the column is. When the move ends it reads once more
 * ({@link ColumnKeep.rebase}): a move may bring no resize, and the next report
 * then held a place from before it, 74 px off the end.
 */

/** The end's tolerance: a column within this of its end holds its end. */
export const END_PX = 8;

/** A place is at least a row tall. */
export const ROW_PX = 32;

/** A move within this is no move, but the keeper's own write coming back or a layout in parts of a pixel. */
const STILL_PX = 0.5;

/** How deep the walk to the box at the view's top edge goes. */
const PLACE_DEPTH = 24;

/** Boxes the walk passes by: they do not move with the column's content. */
const PINNED: ReadonlySet<string> = new Set(["fixed", "sticky", "absolute"]);

/** A table's cell, the deepest box a press inside a table holds. */
const CELL = "table-cell";

/** The keys that press the focused control: Enter, and Space, a button's own key. */
const PRESS_KEYS: ReadonlySet<string> = new Set(["Enter", " "]);

/** One box of a held place, and its top against the view's top edge when the place was read. */
export interface PlaceLink {
  readonly box: HTMLElement;
  readonly offset: number;
}

/** Where the reader stands: at the column's end, or a box at a distance from the view's top edge. */
export type ColumnPlace =
  | { readonly kind: "end" }
  | { readonly kind: "box"; readonly links: readonly PlaceLink[] };

/** What a resize moves: the column's width and height, and the feed's height. */
export interface ColumnSizes {
  readonly width: number;
  readonly height: number;
  readonly feed: number;
}

/**
 * What a resize report does: put the kept place back (`hold`), hold the end the
 * reader's own scroll left him at (`end`), or let his scroll stand and read his
 * place where he stands (`taken`).
 */
export type KeepVerdict = "hold" | "end" | "taken";

/** The column as a resize report finds it, against where the keeper left it. */
export interface KeepFacts {
  /** The column's scrollTop now. */
  readonly at: number;
  /** Its scroll range now. */
  readonly range: number;
  /** Where putting the kept place back takes the column. */
  readonly target: number;
  /** Where the keeper last saw the column: read, or put back. */
  readonly seat: number;
  /** The scroll range the keeper last saw, that of the column the reader saw. */
  readonly seen: number;
  /** The foot the feed draws now, in px. */
  readonly foot: number;
  /** A scroll event came since the keeper last saw the column, and is not weighed yet. */
  readonly scrolled: boolean;
}

/** Every entry's box in the feed: a page turn's frame, whose host draws no box of its own, or a line of the conversation. */
const ENTRY_BOXES =
  ':scope > [role="feed"] > * > article[data-stream-turn], :scope > [role="feed"] > [data-stream-bubble]';

/** A page turn's frame among the entries; a line of the conversation carries no such attribute. */
const PAGE_TURN = "data-stream-turn";

/** What the keeper keeps: the column, the feed in it, and the foot the feed draws under the conversation. */
interface Kept {
  readonly column: HTMLElement;
  readonly feed: HTMLElement;
  /** The foot's height in px; `0` while it draws no room. */
  readonly foot: () => number;
  /** The feed's own inline `margin-block-end`, back as it was while no room is lent. */
  readonly margin: string;
}

/** The column as the keeper last saw it: read, or put back. */
interface ColumnSeen {
  readonly top: number;
  readonly range: number;
  readonly sizes: ColumnSizes;
}

const END: ColumnPlace = { kind: "end" };

/** The reader stands at the column's end: within {@link END_PX} of it, the feed drawing no foot. */
export function atEnd(top: number, range: number, foot: number): boolean {
  return foot === 0 && range - top <= END_PX;
}

/**
 * The last entry is read from its top: a page turn whose top stands `offset` px
 * under the view's top edge, inside a `view` px column. The end is where a page
 * grows while it loads. Held there, a page that grew to 37 px more than the view
 * landed with its heading 37 px above its seat.
 */
export function readsFromTop(
  pageTurn: boolean,
  offset: number,
  view: number,
): boolean {
  return pageTurn && offset >= -STILL_PX && offset < view;
}

/**
 * Where the column goes to put a box back: as far as the box moved since
 * `recorded`, never above the column's top. Past its range the column is lent the
 * rest ({@link roomFor}).
 */
export function heldTop(at: number, offset: number, recorded: number): number {
  return Math.max(0, at + offset - recorded);
}

/**
 * The room the column is lent to reach `target`: how far the target stands past
 * the conversation's own range, rounded up; `0` while the column reaches it by
 * itself. `extent` px in a `view` px column reach `extent - view`, which is less
 * than nothing while they do not fill the view: the room fills the view first.
 */
export function roomFor(target: number, extent: number, view: number): number {
  const own = extent - view;
  return target - Math.max(0, own) > STILL_PX ? Math.ceil(target - own) : 0;
}

/** The column moved since `seen` by more than a layout in parts of a pixel does. */
export function movedFrom(seen: number, at: number): boolean {
  return Math.abs(at - seen) > STILL_PX;
}

/** The column or the feed resized since they were seen: a report is due, or was made. */
export function sizesMoved(seen: ColumnSizes, now: ColumnSizes): boolean {
  return (
    seen.width !== now.width ||
    seen.height !== now.height ||
    seen.feed !== now.feed
  );
}

/** The same entries, in the same order: none came or went. */
export function sameEntries(
  a: readonly HTMLElement[],
  b: readonly HTMLElement[],
): boolean {
  return (
    a.length === b.length && a.every((entry, index) => entry === b.at(index))
  );
}

/**
 * The reader's own scroll, or the browser's: `hold` unless a scroll event came
 * AND the column stands off its seat, off where the browser's clamp alone puts
 * that seat in the new range, and off the place's target. Then it is `end` when
 * he stands at the end he saw, else `taken`. The browser's anchoring and the
 * keeper's own write reach their report before their event, which comes a frame
 * later.
 */
export function keepVerdict(facts: KeepFacts): KeepVerdict {
  const clamped = withinRange(facts.seat, facts.range);
  const browsers =
    !movedFrom(facts.seat, facts.at) || !movedFrom(clamped, facts.at);
  if (!facts.scrolled || browsers || !movedFrom(facts.target, facts.at))
    return "hold";
  return atEnd(facts.at, facts.seen, facts.foot) ? "end" : "taken";
}

/**
 * A key's press on the focused control: Enter or Space going down, the first
 * stroke alone. The repeats of a held key are the same press, and every other key
 * presses nothing.
 */
export function pressesControl(event: KeyboardEvent): boolean {
  return PRESS_KEYS.has(event.key) && !event.repeat;
}

/** THE COLUMN'S READER, KEPT IN PLACE THROUGH EVERY RESIZE, one place at a time. */
export class ColumnKeep {
  private kept: Kept | null = null;
  private place: ColumnPlace | null = null;
  private seen: ColumnSeen | null = null;
  /** The entries the place was read among; with others it is read anew. */
  private entries: readonly HTMLElement[] = [];
  private listening: AbortController | null = null;
  /** A scroll event came since the keeper last saw the column, and is not weighed yet. */
  private scrolled = false;
  /** The weigh booked for after the scroll's frame; `0` while none is. */
  private weighing = 0;
  /** The room lent under the feed, in px; `0` while none is. */
  private room = 0;

  /**
   * Keeps the reader of `column` where he is through every resize of the column
   * and of `feed`: the feed's own entries are his places, `foot` is the room it
   * draws under them, and its `margin-block-end` is the room a held place is
   * lent. His place is read now. Returns the function that ends it all and gives
   * the room back.
   */
  arm(column: HTMLElement, feed: HTMLElement, foot: () => number): () => void {
    this.stop();
    const listening = new AbortController();
    column.addEventListener(
      "scroll",
      () => {
        this.noted();
      },
      { passive: true, signal: listening.signal },
    );
    column.addEventListener(
      "pointerdown",
      (event) => {
        this.pressed(event.target);
      },
      { passive: true, signal: listening.signal },
    );
    column.addEventListener(
      "keydown",
      (event) => {
        if (pressesControl(event)) this.pressed(event.target);
      },
      { passive: true, signal: listening.signal },
    );
    this.listening = listening;
    this.kept = { column, feed, foot, margin: feed.style.marginBlockEnd };
    this.read(this.kept);
    return () => {
      this.stop();
    };
  }

  /**
   * A resize report, after layout and before paint: the place is put back and
   * kept as it was, unless the reader's own scroll moved the column since the
   * keeper last saw it ({@link keepVerdict}); then the end he reached is held, or
   * his scroll stands. While the stream moves the column itself (`busy`), once an
   * entry came or went, or with no box of the place drawn, it is read anew
   * instead and the column is not written.
   */
  resized(busy: boolean): void {
    const kept = this.kept;
    if (kept === null) return;
    const scrolled = this.scrolled;
    this.scrolled = false;
    const target = this.targetOf(kept, busy);
    const verdict =
      target === null ? null : this.verdictOf(kept, target, scrolled);
    if (target === null || verdict === "taken") {
      this.read(kept);
      return;
    }
    if (verdict === "end") this.place = END;
    this.put(kept, verdict === "end" ? this.endOf(kept.column) : target);
  }

  /**
   * The stream's own move is over, as the feed says when a glide lets go: the
   * reader's place is read where the column stands, among the entries drawn now,
   * so that the next report holds what the move left. It never scrolls the
   * column; the room lent under the feed follows the read, as on every read.
   */
  rebase(): void {
    const kept = this.kept;
    if (kept !== null) this.read(kept);
  }

  /** Lets go: the feed is going away, and the room lent under it goes back. */
  stop(): void {
    this.listening?.abort();
    this.listening = null;
    window.clearTimeout(this.weighing);
    this.weighing = 0;
    this.scrolled = false;
    if (this.kept !== null) this.lendRoom(this.kept, 0);
    this.kept = null;
    this.place = null;
    this.seen = null;
    this.entries = [];
  }

  /**
   * A press of a pointer, or of a key on the focused control: the reader is where
   * he pressed, at the row round it in its entry, read now on the layout he
   * pressed on. A press outside the feed's entries reads nothing.
   */
  private pressed(target: EventTarget | null): void {
    const kept = this.kept;
    if (kept === null || !(target instanceof Element)) return;
    const entries = this.entriesOf(kept);
    const entry = entries.find((each) => each.contains(target));
    if (entry === undefined) return;
    this.entries = entries;
    this.place = {
      kind: "box",
      links: this.pressedLinks(entry, target, this.edgeOf(kept.column)),
    };
    this.see(kept);
  }

  /**
   * From the entry down to the deepest box at least a row tall round `target`,
   * inside a table its cell, each with its top against the edge.
   */
  private pressedLinks(
    entry: HTMLElement,
    target: Element,
    edge: number,
  ): PlaceLink[] {
    const links: PlaceLink[] = [];
    for (
      let node: Element | null = this.cellOf(entry, target) ?? target;
      node !== null && node !== entry;
      node = node.parentElement
    ) {
      if (!(node instanceof HTMLElement) || links.length >= PLACE_DEPTH - 1)
        continue;
      const rect = node.getBoundingClientRect();
      if (rect.height >= ROW_PX)
        links.unshift({ box: node, offset: rect.top - edge });
    }
    return [
      { box: entry, offset: entry.getBoundingClientRect().top - edge },
      ...links,
    ];
  }

  /**
   * The innermost table cell round `target` inside `entry`; `null` outside a
   * table. Its top is its row's, where a box inside it moves within the row
   * whenever another cell wraps.
   */
  private cellOf(entry: HTMLElement, target: Element): Element | null {
    for (
      let node: Element | null = target;
      node !== null && node !== entry;
      node = node.parentElement
    ) {
      if (getComputedStyle(node).display === CELL) return node;
    }
    return null;
  }

  /** A scroll: noted, never read, and weighed once its frame has painted. No layout is read in a scroll event. */
  private noted(): void {
    this.scrolled = true;
    if (this.weighing !== 0) return;
    this.weighing = window.setTimeout(() => {
      this.weighing = 0;
      this.weigh();
    }, 0);
  }

  /**
   * After the scroll's frame, layout clean: a column still at the sizes the
   * keeper last saw was moved by the reader's own scroll, and his place is
   * read where he stands. A resize since is left to its report, which weighs
   * the scroll on the laid-out column.
   */
  private weigh(): void {
    const kept = this.kept;
    const seen = this.seen;
    if (kept === null || seen === null || !this.scrolled) return;
    if (sizesMoved(seen.sizes, this.sizesOf(kept))) return;
    this.scrolled = false;
    if (movedFrom(seen.top, kept.column.scrollTop)) this.read(kept);
  }

  /** The report's verdict on the column, against where the keeper last saw it. */
  private verdictOf(
    kept: Kept,
    target: number,
    scrolled: boolean,
  ): KeepVerdict {
    const seen = this.seen;
    if (seen === null) return "hold";
    const column = kept.column;
    return keepVerdict({
      at: column.scrollTop,
      range: column.scrollHeight - column.clientHeight,
      target,
      seat: seen.top,
      seen: seen.range,
      foot: this.footOf(kept),
      scrolled,
    });
  }

  /**
   * The column written to `top`, and seen there: the room it needs is lent first,
   * then comes one `instant` write, and none when it stands there already.
   */
  private put(kept: Kept, top: number): void {
    this.lend(kept, top);
    if (movedFrom(kept.column.scrollTop, top))
      kept.column.scrollTo({ top, behavior: "instant" });
    this.see(kept);
  }

  /** The reader's place read where the column stands, and the room kept to what holds him there. */
  private read(kept: Kept): void {
    const entries = this.entriesOf(kept);
    this.entries = entries;
    this.place = this.placeOf(kept.column, entries, this.footOf(kept));
    this.lend(kept, kept.column.scrollTop);
    this.see(kept);
  }

  /** The room `top` needs under the conversation: lent, resized or given back. */
  private lend(kept: Kept, top: number): void {
    this.lendRoom(
      kept,
      roomFor(top, this.extentOf(kept), kept.column.clientHeight),
    );
  }

  /** The feed's `margin-block-end` as `room` px, its own value back at `0`; nothing is written while it stands there. */
  private lendRoom(kept: Kept, room: number): void {
    if (room === this.room) return;
    this.room = room;
    kept.feed.style.marginBlockEnd =
      room > 0 ? `${String(room)}px` : kept.margin;
  }

  /** The blank room under the conversation, the feed's foot and the room lent: never the reader's end. */
  private footOf(kept: Kept): number {
    return kept.foot() + this.room;
  }

  /**
   * The conversation's own extent in the column's scroll space: the feed's
   * bottom with its foot and without the room after it, and the column's bottom
   * padding. It is never the scroll height, which is the view's while the
   * conversation is shorter than the view.
   */
  private extentOf(kept: Kept): number {
    const column = kept.column;
    const bottom =
      kept.feed.getBoundingClientRect().bottom - this.edgeOf(column);
    const padding = Number.parseFloat(getComputedStyle(column).paddingBottom);
    return column.scrollTop + bottom + (Number.isFinite(padding) ? padding : 0);
  }

  private see(kept: Kept): void {
    const column = kept.column;
    this.seen = {
      top: column.scrollTop,
      range: column.scrollHeight - column.clientHeight,
      sizes: this.sizesOf(kept),
    };
  }

  private sizesOf(kept: Kept): ColumnSizes {
    return {
      width: kept.column.clientWidth,
      height: kept.column.clientHeight,
      feed: kept.feed.offsetHeight,
    };
  }

  /** The feed's entries, oldest first. */
  private entriesOf(kept: Kept): HTMLElement[] {
    return Array.from(kept.feed.querySelectorAll<HTMLElement>(ENTRY_BOXES));
  }

  /**
   * Where putting the place back takes the column, past its range when the place
   * needs room; `null` while the stream moves it (`busy`), once an entry came or
   * went, or with none of the place's boxes drawn any more.
   */
  private targetOf(kept: Kept, busy: boolean): number | null {
    const place = this.place;
    if (
      busy ||
      place === null ||
      !sameEntries(this.entries, this.entriesOf(kept))
    )
      return null;
    const column = kept.column;
    if (place.kind === "end") return this.endOf(column);
    return this.heldOf(place.links, column);
  }

  /** The column's end, inside its scroll range. */
  private endOf(column: HTMLElement): number {
    const range = column.scrollHeight - column.clientHeight;
    return withinRange(range, range);
  }

  /** Where the column puts the deepest box of the place still drawn back; `null` when none is. */
  private heldOf(
    links: readonly PlaceLink[],
    column: HTMLElement,
  ): number | null {
    const link = [...links]
      .reverse()
      .find((candidate) => this.drawn(candidate.box));
    if (link === undefined) return null;
    const offset = link.box.getBoundingClientRect().top - this.edgeOf(column);
    return heldTop(column.scrollTop, offset, link.offset);
  }

  /** The reader's place now: the end, the page he reads, or the box at the view's top edge; `null` with nothing there. */
  private placeOf(
    column: HTMLElement,
    entries: readonly HTMLElement[],
    foot: number,
  ): ColumnPlace | null {
    const edge = this.edgeOf(column);
    const view = column.clientHeight;
    const ends = atEnd(
      column.scrollTop,
      column.scrollHeight - column.clientHeight,
      foot,
    );
    if (ends && !this.lastReadFromTop(entries, edge, view)) return END;
    let across: HTMLElement | null = null;
    for (const entry of entries) {
      const box = entry.getBoundingClientRect();
      const offset = box.top - edge;
      if (offset >= view) break;
      if (offset >= -STILL_PX)
        return { kind: "box", links: [{ box: entry, offset }] };
      if (across === null && box.bottom > edge) across = entry;
    }
    return across === null
      ? null
      : { kind: "box", links: this.walk(across, edge) };
  }

  /** The conversation ends in a page turn its reader reads from the top ({@link readsFromTop}). */
  private lastReadFromTop(
    entries: readonly HTMLElement[],
    edge: number,
    view: number,
  ): boolean {
    const last = entries.at(-1);
    if (last === undefined) return false;
    const offset = last.getBoundingClientRect().top - edge;
    return readsFromTop(last.hasAttribute(PAGE_TURN), offset, view);
  }

  /** From an entry across the edge down to the deepest box at least a row tall at it, with the boxes on the way. */
  private walk(entry: HTMLElement, edge: number): PlaceLink[] {
    const links: PlaceLink[] = [];
    let box: HTMLElement | null = entry;
    while (box !== null && links.length < PLACE_DEPTH) {
      const rect = box.getBoundingClientRect();
      links.push({ box, offset: rect.top - edge });
      if (rect.top >= edge) break;
      const next = this.firstAcross(box, edge);
      box =
        next !== null && next.getBoundingClientRect().height >= ROW_PX
          ? next
          : null;
    }
    return links;
  }

  /** The first box in `parent`, in tree order, not wholly above the edge: through `display: contents`, past pinned boxes. */
  private firstAcross(parent: Element, edge: number): HTMLElement | null {
    for (const child of Array.from(parent.children)) {
      const found =
        child instanceof HTMLElement ? this.across(child, edge) : null;
      if (found !== null) return found;
    }
    return null;
  }

  /** `child`, or the first box inside it when it draws no box of its own, unless wholly above the edge or pinned. */
  private across(child: HTMLElement, edge: number): HTMLElement | null {
    const rect = child.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return getComputedStyle(child).display === "contents"
        ? this.firstAcross(child, edge)
        : null;
    }
    if (rect.bottom <= edge || PINNED.has(getComputedStyle(child).position))
      return null;
    return child;
  }

  /** A box still in the page and drawn. */
  private drawn(box: HTMLElement): boolean {
    if (!box.isConnected) return false;
    const rect = box.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }

  /** The view's top edge in the window: the column's border box top, past its border. */
  private edgeOf(column: HTMLElement): number {
    return column.getBoundingClientRect().top + column.clientTop;
  }
}
