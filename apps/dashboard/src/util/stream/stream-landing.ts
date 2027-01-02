import type {
  StreamArrival,
  StreamFrameHandle,
} from "../../type/stream/stream.types.ts";
import { textOf } from "./stream-heading.ts";
import {
  arrivalLine,
  arrivalTarget,
  footRoom,
  offsetWithin,
  type ArrivalMarks,
  type ColumnGlide,
} from "./stream-scroll.ts";
import type { StreamWatch } from "./stream-watch.ts";

/** The command bar — an arrival never takes the caret out of it. */
const COMMAND_BAR = "[data-stream-bar]";

/**
 * Marks a heading the stream itself made focusable, so that it draws no focus
 * ring (styles/pages/layout.css). One with a `tabindex` of its own keeps its ring.
 */
const GREETED = "data-stream-greeted";

/** How the column is moved: at once under reduced motion, a glide otherwise. */
export function columnMotion(): ScrollBehavior {
  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return reduced ? "instant" : "smooth";
}

/**
 * HOW AN ARRIVAL LANDS — the feed's moves of the column, apart from the feed's
 * own wiring. An arrival puts the separator line right above its turn at the
 * column's top edge (the column's top for the first turn) with ONE write, held
 * there by the glide until the column settles; a `page` arrival then greets
 * the page: its title is announced and its heading takes the keyboard.
 *
 * Every offset is a LAYOUT offset summed up the offset parents to the feed's
 * own box (`root`, which is positioned) — never a client rect of the target,
 * which an arrival's own motion would skew.
 */
export class StreamLanding {
  /** Watches the arrived turn for the heading its page had not drawn yet. */
  private awaited: MutationObserver | null = null;
  /** Nothing was sent anywhere in this column yet: it stands at its first page, or where its reader has scrolled. */
  private isNew = true;

  private readonly root: HTMLElement;
  private readonly glide: ColumnGlide;
  private readonly watch: StreamWatch;
  private readonly motion: ScrollBehavior;
  private readonly announce: (text: string) => void;

  constructor(
    root: HTMLElement,
    glide: ColumnGlide,
    watch: StreamWatch,
    motion: ScrollBehavior,
    announce: (text: string) => void,
  ) {
    this.root = root;
    this.glide = glide;
    this.watch = watch;
    this.motion = motion;
    this.announce = announce;
  }

  /**
   * Carry out `arrival` on `column`; nothing when its turn has no frame. A new
   * column is not sent to its first page, for it stands there already: the
   * server sent that page, and its reader may have scrolled before the browser
   * took it over.
   */
  arrive(
    arrival: StreamArrival,
    column: HTMLElement,
    frames: readonly StreamFrameHandle[],
  ): void {
    const frame = frames.find(
      (candidate) => candidate.turnId() === arrival.turnId,
    );
    if (frame === undefined) return;
    const isThere =
      this.isNew && arrival.kind === "restore" && frame === frames.at(0);
    this.isNew = false;
    if (isThere) return;
    const behavior = arrival.kind === "restore" ? "instant" : this.motion;
    this.watch.hold();
    this.glide.land(
      column,
      () => this.landingOf(frame, column, frames),
      behavior,
    );
    // A newer arrival ends the greeting an older one still waited to finish.
    this.stop();
    if (arrival.kind === "page") this.greet(frame);
  }

  /** The feed is going, or the column moved on: nothing waits for a heading any more. */
  stop(): void {
    this.awaited?.disconnect();
    this.awaited = null;
  }

  /** The column goes to its END and lets go there. */
  toEnd(column: HTMLElement): void {
    this.isNew = false;
    this.watch.hold();
    this.glide.start(
      column,
      () => column.scrollHeight - column.clientHeight,
      this.motion,
    );
  }

  /**
   * The blank room under the conversation that lets the LAST turn's line reach
   * the column's top edge however short its page is — `0` when the
   * conversation under that line fills the column. Never a turn's own height.
   */
  footOf(
    column: HTMLElement,
    frames: readonly StreamFrameHandle[],
    footBox: HTMLElement,
  ): number {
    const last = frames.at(-1);
    if (last === undefined) return 0;
    const view = column.clientHeight;
    const floor = Number.parseFloat(getComputedStyle(column).paddingBottom);
    const content = this.scrollOffset(footBox, column) + floor;
    return footRoom(
      arrivalLine(this.marksOf(last, column, frames), view),
      view,
      content,
    );
  }

  private landingOf(
    frame: StreamFrameHandle,
    column: HTMLElement,
    frames: readonly StreamFrameHandle[],
  ): number {
    const range = column.scrollHeight - column.clientHeight;
    return arrivalTarget(
      this.marksOf(frame, column, frames),
      column.clientHeight,
      range,
    );
  }

  /** The line above the turn: its own lead line, else the trailing line of the frame before it. */
  private marksOf(
    frame: StreamFrameHandle,
    column: HTMLElement,
    frames: readonly StreamFrameHandle[],
  ): ArrivalMarks {
    const index = frames.indexOf(frame);
    const before =
      index > 0 ? (frames.at(index - 1)?.trailLine() ?? null) : null;
    const separator = frame.leadLine() ?? before;
    const heading = frame.heading();
    return {
      line: separator === null ? null : this.scrollOffset(separator, column),
      top: this.scrollOffset(frame.article(), column),
      titleBottom:
        heading === null
          ? null
          : this.scrollOffset(heading, column) + heading.offsetHeight,
    };
  }

  /** `element`'s top in the column's scroll space. */
  private scrollOffset(element: HTMLElement, column: HTMLElement): number {
    const within = offsetWithin(element, this.root);
    const anchor = within === null ? element : this.root;
    const top =
      anchor.getBoundingClientRect().top - column.getBoundingClientRect().top;
    return column.scrollTop + top + (within ?? 0);
  }

  /**
   * The page is announced by its TITLE, and its heading takes the keyboard.
   * While it has drawn no heading it is announced by what the navigation calls
   * it, and not at all while its heading still reads a part of its address. The
   * rest of the greeting waits for the title, and the keyboard is then left
   * where it is when the merchant has moved the caret meanwhile.
   */
  private greet(frame: StreamFrameHandle): void {
    const heading = frame.heading();
    const title = titleOf(heading);
    if (heading !== null && title !== null) {
      this.announce(`${title} opened`);
      this.focusHeading(frame, heading);
      return;
    }
    const said = heading === null ? `${frame.label()} opened` : null;
    if (said !== null) this.announce(said);
    if (typeof MutationObserver === "undefined") return;
    const caret = document.activeElement;
    const awaited = new MutationObserver(() => {
      const late = frame.heading();
      const named = titleOf(late);
      if (late === null || named === null) return;
      this.stop();
      if (`${named} opened` !== said) this.announce(`${named} opened`);
      if (document.activeElement === caret) this.focusHeading(frame, late);
    });
    awaited.observe(frame.article(), {
      childList: true,
      subtree: true,
      characterData: true,
    });
    this.awaited = awaited;
  }

  /**
   * The heading takes the keyboard — unless the caret is in the command bar
   * (the merchant is typing there) or the page itself already took it (a form
   * focusing its first field).
   */
  private focusHeading(frame: StreamFrameHandle, heading: HTMLElement): void {
    const caret = document.activeElement;
    if (
      caret !== null &&
      (caret.closest(COMMAND_BAR) !== null || frame.article().contains(caret))
    ) {
      return;
    }
    if (!heading.hasAttribute("tabindex")) {
      heading.setAttribute("tabindex", "-1");
      heading.setAttribute(GREETED, "");
    }
    heading.focus({ preventScroll: true });
  }
}

/**
 * What `heading` calls its page, or `null` while it calls it nothing: no
 * heading, an empty one, or one that reads a segment of the address the browser
 * shows. A page may draw the code of its record there until the name has loaded.
 */
function titleOf(heading: HTMLElement | null): string | null {
  const title = textOf(heading);
  if (title === "") return null;
  return window.location.pathname.split("/").includes(title) ? null : title;
}
