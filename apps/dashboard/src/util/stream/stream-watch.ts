/**
 * Which page is in view: the one with the most of itself inside the column,
 * once the column has been still for {@link SETTLE_MS}. A fast scroll past ten
 * pages so picks once, not ten times.
 *
 * Observers say that the column moved, not a listener for scrolling. While the
 * dashboard moves the column itself the watch is held, however long that takes,
 * so the pages it passes on the way are never picked.
 *
 * It also tells which pages are near the column, so that one further away needs
 * no layout and no paint, and whether the reader is at the column's end.
 */

/** How long, in milliseconds, the column must be still before the page most in view is picked. */
export const SETTLE_MS = 160;

/** Every 5 % of a frame that comes into view or leaves it says that the column moved. */
const FRAME_THRESHOLDS = Array.from({ length: 21 }, (_, step) => step / 20);

/** Near is within one height of the column above or below it. */
const NEAR_MARGIN = "100% 0px 100% 0px";

/** The reader is at the end when that is within 48 px of the column's lower edge. */
const END_MARGIN = "0px 0px 48px 0px";

/** The attribute in which each frame says which page it holds. */
const TURN_ATTRIBUTE = "data-stream-turn";

/** The frame of one page, by the page's id. */
export interface TurnBox {
  readonly id: string;
  readonly box: Element;
}

/** What the watch reports. */
export interface StreamWatchEvents {
  /** The column has been still: pick the page in view. */
  readonly settle: () => void;
  /** The reader reached the column's end, or left it. */
  readonly parked: (parked: boolean) => void;
  /** These pages came near the column, or left it, by their ids. */
  readonly near: (changes: ReadonlyMap<string, boolean>) => void;
}

export class StreamWatch {
  private frames: IntersectionObserver | null = null;
  private nearby: IntersectionObserver | null = null;
  private end: IntersectionObserver | null = null;
  private timer = 0;
  private held = false;
  private atEnd = true;

  private readonly events: StreamWatchEvents;

  constructor(events: StreamWatchEvents) {
    this.events = events;
  }

  /** Whether the reader is at the column's end. */
  parked(): boolean {
    return this.atEnd;
  }

  /** Watches the column and its end, where the browser has observers at all. */
  arm(column: Element, end: Element): void {
    if (typeof IntersectionObserver === "undefined") return;
    this.frames = new IntersectionObserver(
      () => {
        this.restart();
      },
      { root: column, threshold: FRAME_THRESHOLDS },
    );
    this.nearby = new IntersectionObserver(
      (entries) => {
        this.events.near(nearOf(entries));
      },
      { root: column, rootMargin: NEAR_MARGIN },
    );
    this.end = new IntersectionObserver(
      (entries) => {
        const latest = entries.at(-1);
        if (latest === undefined) return;
        this.atEnd = latest.isIntersecting;
        this.events.parked(this.atEnd);
      },
      { root: column, rootMargin: END_MARGIN },
    );
    this.end.observe(end);
  }

  /** The frames to weigh, one for each page; to call again whenever they were drawn anew. */
  watchFrames(boxes: readonly Element[]): void {
    this.frames?.disconnect();
    this.nearby?.disconnect();
    for (const box of boxes) {
      this.frames?.observe(box);
      this.nearby?.observe(box);
    }
  }

  /** The dashboard moves the column itself: no page is picked until it lets go. */
  hold(): void {
    this.held = true;
    window.clearTimeout(this.timer);
    this.timer = 0;
  }

  /** The dashboard let go of the column: a page is picked once it has been still for {@link SETTLE_MS}. */
  release(): void {
    this.held = false;
    this.restart();
  }

  stop(): void {
    this.frames?.disconnect();
    this.nearby?.disconnect();
    this.end?.disconnect();
    window.clearTimeout(this.timer);
    this.timer = 0;
  }

  private restart(): void {
    window.clearTimeout(this.timer);
    this.timer = 0;
    if (this.held) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.events.settle();
    }, SETTLE_MS);
  }
}

/**
 * The page with the most pixels inside the column. Of two alike it is the one
 * that was the centre, so two pages that share the view never swap back and
 * forth. `null` when no page is in view at all.
 */
export function mostInView(
  column: Element,
  turns: readonly TurnBox[],
  centre: string | null,
): string | null {
  const view = column.getBoundingClientRect();
  let best: string | null = null;
  let bestPx = 0;
  for (const turn of turns) {
    const box = turn.box.getBoundingClientRect();
    const px = Math.min(box.bottom, view.bottom) - Math.max(box.top, view.top);
    const wins = px > bestPx || (px > 0 && px === bestPx && turn.id === centre);
    if (!wins) continue;
    best = turn.id;
    bestPx = px;
  }
  return best;
}

/** The near pages after one report; the same set again when nothing changed in it. */
export function nearAfter(
  near: ReadonlySet<string>,
  changes: ReadonlyMap<string, boolean>,
): ReadonlySet<string> {
  const next = new Set(near);
  for (const [id, isNear] of changes) {
    if (isNear) next.add(id);
    else next.delete(id);
  }
  return next.size === near.size && [...next].every((id) => near.has(id))
    ? near
    : next;
}

/** One report of an observer as near or not, by page; the last entry for a frame counts. */
export function nearOf(
  entries: readonly IntersectionObserverEntry[],
): ReadonlyMap<string, boolean> {
  const changes = new Map<string, boolean>();
  for (const entry of entries) {
    const id = entry.target.getAttribute(TURN_ATTRIBUTE);
    if (id !== null) changes.set(id, entry.isIntersecting);
  }
  return changes;
}
