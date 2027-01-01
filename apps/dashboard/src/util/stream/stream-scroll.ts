/**
 * Where an opened page comes to rest in the column, and how the column gets
 * there.
 *
 * The line above the page comes to rest at the column's top edge, and for the
 * first page the column's own top does. All places are read from the layout,
 * never from a drawn box, so a page that is still moving in does not move the
 * target.
 *
 * The way there is one smooth movement ({@link ColumnGlide}) without a jump.
 * The browser sets its pace by the distance: 700 px take about 430 ms, 5,000 px
 * about 1.2 s. It does not stop such a movement for the reader's wheel, so the
 * glide watches every frame and stops the column itself.
 *
 * A page far from the view stands at an estimated height until it comes near,
 * and it comes near only because the column moved there. Measured at 390 px
 * wide: pages estimated at 670 px were drawn at 1,945 px and 1,884 px up to
 * three frames after the line was reached, which left the column 2,489 px
 * short. So a landing holds its line until the column has settled or the reader
 * takes it.
 */

/** The line counts as reached within so many pixels of the column's top edge. */
export const LINE_PX = 1;

/** A frame that moves away from the target by more than this is not the glide's. */
export const HOLD_PX = 2;

/** So many frames the column may stand still, short of its target, before a glide counts as over. */
export const STILL_FRAMES = 4;

/** So much of a view is seen of a way to the column's end that is longer than one. */
const LAST_STRETCH = 0.25;

/** Keys that scroll the column when no field has the caret. */
const SCROLL_KEYS: ReadonlySet<string> = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

/** Where the page that was opened stands, in the column's scroll space. */
export interface ArrivalMarks {
  /** The line right above the page; `null` when nothing stands before it. */
  readonly line: number | null;
  /** The top of the page's frame. */
  readonly top: number;
  /** The bottom of the page's title; `null` while the page draws none. */
  readonly titleBottom: number | null;
}

/** One frame of a glide, as {@link glideVerdict} weighs it. */
export interface GlideStep {
  /** The column's scrollTop on the frame before. */
  readonly previous: number;
  /** The column's scrollTop now. */
  readonly at: number;
  /** Where the glide is taking the column. */
  readonly to: number;
  /** The target, read again in this frame. */
  readonly target: number;
  /** Frames the column has stood still before this one. */
  readonly still: number;
}

/** What a glide does after one frame. */
export type GlideVerdict =
  "retarget" | "reader" | "landed" | "still" | "moving";

/**
 * What a landing that holds its line does when something may have moved:
 * nothing (`kept`), put its line back (`reseat`), or let go (`taken`).
 */
export type HoldVerdict = "kept" | "reseat" | "taken";

/**
 * The top of `element` in the layout of `ancestor`, summed up over its offset
 * parents; `null` when `ancestor` is none of them.
 */
export function offsetWithin(
  element: HTMLElement,
  ancestor: Element,
): number | null {
  let top = 0;
  let node: Element | null = element;
  while (node instanceof HTMLElement && node !== ancestor) {
    top += node.offsetTop;
    node = node.offsetParent;
  }
  return node === ancestor ? top : null;
}

/** `top` inside the column's scroll range, `0` to `range`. */
export function withinRange(top: number, range: number): number {
  return Math.min(Math.max(0, top), Math.max(0, range));
}

/**
 * Where a page lands, before the column is asked whether it reaches that: the
 * line above the page, or the column's top for the first page. When the title
 * would then lie below the view, it is the page's own top.
 */
export function arrivalLine(marks: ArrivalMarks, view: number): number {
  const line = marks.line ?? 0;
  const titleFits =
    marks.titleBottom === null || marks.titleBottom - line <= view;
  return titleFits ? line : marks.top;
}

/** The scrollTop a page lands at: its {@link arrivalLine}, inside the scroll range. */
export function arrivalTarget(
  marks: ArrivalMarks,
  view: number,
  range: number,
): number {
  return withinRange(arrivalLine(marks, view), range);
}

/**
 * The height of the foot, the empty room below the last page: how far `target`
 * stands beyond the column's reach, rounded up, so that the line above a short
 * page can come to the top and nobody can scroll past it. It is `0` when the
 * column reaches the target already, and for a target at the column's own top.
 *
 * The reach, `content - view`, is less than nothing while all pages together do
 * not fill the view, and it stays so here: counted as 0, 924 px of pages in a
 * column of 936 px left the line 12 px below the top edge.
 */
export function footRoom(
  target: number,
  view: number,
  content: number,
): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.ceil(target - (content - view)));
}

/** Whether the column stands off `mark` by more than {@link LINE_PX}. */
export function standsOff(at: number, mark: number): boolean {
  return Math.abs(at - mark) > LINE_PX;
}

/** Whether the column moved away from `to` by more than {@link HOLD_PX}. */
export function movesAway(previous: number, at: number, to: number): boolean {
  return Math.abs(at - to) - Math.abs(previous - to) > HOLD_PX;
}

/**
 * Where the glide to the column's end begins. A way longer than the view is not
 * gone through page by page, because the words at its end are being written
 * already: only its last stretch is seen.
 */
export function endGlideFrom(at: number, to: number, view: number): number {
  return Math.abs(to - at) > view
    ? to - Math.sign(to - at) * view * LAST_STRETCH
    : at;
}

/** One frame of a glide: follow a line that moved, leave it to the reader, land, or go on. */
export function glideVerdict(step: GlideStep): GlideVerdict {
  if (standsOff(step.target, step.to)) return "retarget";
  if (movesAway(step.previous, step.at, step.to)) return "reader";
  if (!standsOff(step.at, step.to)) return "landed";
  return step.still >= STILL_FRAMES ? "still" : "moving";
}

/**
 * A landing that holds its line against the column: `at` is the column's
 * scrollTop now, `seat` where the hold last left it, `line` where the line
 * stands. With the column on its line nothing is to do; the browser may have
 * moved the two together. A line that moved while the column kept its seat is
 * put back. A column off its seat and off its line was scrolled by someone else,
 * also when the event of that scroll has not come yet: a timer can run before
 * it, and would otherwise take the column back from the reader.
 */
export function holdVerdict(
  at: number,
  seat: number,
  line: number,
): HoldVerdict {
  if (!standsOff(at, line)) return "kept";
  return standsOff(at, seat) ? "taken" : "reseat";
}

/** Whether a key scrolls the column. One that is pressed in a field types there instead. */
export function scrollsColumn(event: KeyboardEvent): boolean {
  if (!SCROLL_KEYS.has(event.key)) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return true;
  return (
    !target.isContentEditable &&
    target.closest("input, textarea, select") === null
  );
}

/**
 * What moves the column, one glide at a time; a newer one takes the place of
 * the one that runs. `released` is called once for each glide, when it stops
 * moving the column: it is there (a landing then goes on holding its line), it
 * stopped short, it was halted, or the reader took over. It is not called when
 * a newer glide took its place, nor when a hold ends.
 */
export class ColumnGlide {
  private column: HTMLElement | null = null;
  private frame = 0;
  private listening: AbortController | null = null;
  /** Says where the glide goes; a hold asks it again at every resize. */
  private read: (() => number) | null = null;
  /** Whether this glide is a landing, which holds its line once it is there. */
  private landing = false;
  /** Where the hold last left the column; `null` while the glide still moves it, or none runs. */
  private seat: number | null = null;

  private readonly released: () => void;

  constructor(released: () => void) {
    this.released = released;
  }

  /**
   * Takes `column` to where `read` says and lets go there: the way to the
   * column's end. The place is read on the next animation frame, when the layout
   * has come to rest. A long way is cut short ({@link endGlideFrom}).
   */
  start(
    column: HTMLElement,
    read: () => number,
    behavior: ScrollBehavior,
  ): void {
    this.begin(column, read, behavior, false);
  }

  /**
   * Takes `column` to the line of a page and then holds that line
   * ({@link reseat}) until the reader acts, a newer glide begins, or
   * {@link settle} ends it.
   */
  land(
    column: HTMLElement,
    read: () => number,
    behavior: ScrollBehavior,
  ): void {
    this.begin(column, read, behavior, true);
  }

  /**
   * To call when the pages changed their height: a landing that holds its line
   * puts it back at the column's top edge, at once. `true` when that moved the
   * column. It does nothing while the glide still moves, which follows the line
   * by itself, nor after it let go. Over a scroll it did not make it writes
   * nothing and lets go ({@link holdVerdict}).
   */
  reseat(): boolean {
    const column = this.column;
    const read = this.read;
    if (column === null || read === null || this.seat === null) return false;
    const line = read();
    const verdict = holdVerdict(column.scrollTop, this.seat, line);
    if (verdict === "taken") {
      this.yieldTo(column);
      return false;
    }
    if (verdict === "reseat")
      column.scrollTo({ top: line, behavior: "instant" });
    this.seat = column.scrollTop;
    return verdict === "reseat";
  }

  /**
   * To call when the column has settled: the hold ends. When the line has moved
   * since the last resize it is put back instead and held on (`false`), until
   * the column settles again.
   */
  settle(): boolean {
    if (this.seat === null) return true;
    if (this.reseat()) return false;
    this.letGo(false);
    return true;
  }

  /**
   * Stops following or holding, because another page is on its way: a glide to
   * the column's end would follow that page past its line. The column rests
   * where the last `scrollTo` takes it.
   */
  halt(): void {
    this.letGo(true);
  }

  /** Lets go without calling `released`, when the column goes away. */
  stop(): void {
    this.letGo(false);
  }

  /** Whether a glide moves the column or a landing holds its line; nothing else may move it then. */
  busy(): boolean {
    return this.column !== null;
  }

  private begin(
    column: HTMLElement,
    read: () => number,
    behavior: ScrollBehavior,
    landing: boolean,
  ): void {
    this.letGo(false);
    this.column = column;
    this.read = read;
    this.landing = landing;
    this.listen(column);
    this.frame = requestAnimationFrame(() => {
      this.go(column, read, behavior);
    });
  }

  private go(
    column: HTMLElement,
    read: () => number,
    behavior: ScrollBehavior,
  ): void {
    let to = read();
    if (!this.landing) {
      const from = endGlideFrom(column.scrollTop, to, column.clientHeight);
      column.scrollTo({ top: from, behavior: "instant" });
    }
    let previous = column.scrollTop;
    let still = 0;
    column.scrollTo({ top: to, behavior });
    const follow = (): void => {
      const at = column.scrollTop;
      const target = read();
      const verdict = glideVerdict({ previous, at, to, target, still });
      if (verdict === "reader") {
        this.yieldTo(column);
        return;
      }
      if (verdict === "landed" || verdict === "still") {
        this.reached(column);
        return;
      }
      if (verdict === "retarget") {
        to = target;
        column.scrollTo({ top: to, behavior });
      }
      still = at === previous ? still + 1 : 0;
      previous = at;
      this.frame = requestAnimationFrame(follow);
    };
    this.frame = requestAnimationFrame(follow);
  }

  /** The glide is over: a landing holds its line from here on, any other lets go. */
  private reached(column: HTMLElement): void {
    if (!this.landing) {
      this.letGo(true);
      return;
    }
    this.frame = 0;
    this.seat = column.scrollTop;
    this.released();
  }

  /**
   * The reader's own hands on the column end the glide and the hold: a wheel, a
   * finger, the scrollbar, a key that scrolls and, during a hold, any scroll
   * that takes the column off its seat.
   */
  private listen(column: HTMLElement): void {
    const listening = new AbortController();
    const options = { passive: true, signal: listening.signal };
    const reader = (): void => {
      this.yieldTo(column);
    };
    column.addEventListener("wheel", reader, options);
    column.addEventListener("touchmove", reader, options);
    column.addEventListener(
      "pointerdown",
      (event) => {
        if (event.target === column) this.yieldTo(column);
      },
      options,
    );
    column.addEventListener(
      "keydown",
      (event) => {
        if (scrollsColumn(event)) this.yieldTo(column);
      },
      options,
    );
    column.addEventListener(
      "scroll",
      () => {
        if (this.seat !== null && standsOff(column.scrollTop, this.seat))
          this.yieldTo(column);
      },
      options,
    );
    this.listening = listening;
  }

  /**
   * The reader took the column: a glide that still moves stops where the column
   * stands, by one `scrollTo` to that very place; a hold just lets go.
   */
  private yieldTo(column: HTMLElement): void {
    if (this.column !== column) return;
    if (this.seat === null)
      column.scrollTo({ top: column.scrollTop, behavior: "instant" });
    this.letGo(true);
  }

  private letGo(notify: boolean): void {
    if (this.column === null) return;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.listening?.abort();
    this.listening = null;
    this.column = null;
    this.read = null;
    const moving = this.seat === null;
    this.seat = null;
    if (notify && moving) this.released();
  }
}
