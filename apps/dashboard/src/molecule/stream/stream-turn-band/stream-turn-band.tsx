"use client";

import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";

import { BAR_ACTIONS_CHANGES } from "@frame/ui/util/stream/stream-bar-actions.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { StreamBarSeat } from "../../../util/stream/stream-bar-seat.ts";
import {
  readTurnCrumbs,
  type TurnCrumb,
} from "../../../util/stream/stream-heading.ts";
import { STREAM_PILL_SHARE } from "../../../util/stream/stream-turn-band.ts";
import styles from "./stream-turn-band.module.css";
import { words } from "./words.ts";

/** The stream's one scroller — the content column. */
const CONTENT_COLUMN = "#layout-content";

/** A page turn's own box. */
const TURN = "[data-stream-turn]";

/**
 * EVERYTHING ABOVE THE COLUMN'S TOP EDGE — the column's box grown without
 * bound upward and shrunk to nothing from below — so a heading wholly inside
 * it is gone, and a jump from below straight to above (a fling, the scrollbar,
 * End) still crosses the region's threshold and is reported.
 */
const ABOVE_TOP = "100000px 0px -100% 0px";

/** The pill's mark while its crumbs are dropped to give the title the room. */
const CRUMBS_DROPPED = "data-stream-crumbs-dropped";

/** The row's mark while the bar that shares it still rests — the pill waits. */
const PILL_WAITS = "data-stream-pill-wait";

/** The row's mark while a bar shares it — the frosted bar then swaps in at once. */
const PILL_SHARED = "data-stream-pill-shared";

/** The row's mark while the sharing bar is pinned — below `@md` its line joins the bar. */
const BAR_JOINED = "data-stream-bar-joined";

/** The row's mark while the seat's buttons are wider than its room — the seat then scrolls sideways. */
const SEAT_SCROLLS = "data-stream-bar-seat-scrolls";

/**
 * What the stylesheet sets on the pill while the row is still a resting bar's
 * and the pill waits. The wait is a container query's word — it holds only on
 * a page frame of `@md` and up — so the script reads it off the pill instead
 * of measuring the frame a second time.
 */
const BAR_WAITS = "--fc-stream-turn-bar-waits";

interface StreamTurnBandProps {
  /** The page's own heading — the page header's title, else its first `h1`. */
  heading: HTMLElement;
  /** The turn's page box — where pressing the title scrolls back to. */
  page: HTMLElement;
  /** The turn's title, as its record keeps it. */
  title: string;
  /** Hears whether the pill stands, and `false` when the band goes. */
  onStand?: (stands: boolean) => void;
}

/**
 * THE COMPACT TITLE PILL OF ONE PAGE TURN.
 *
 * While the turn's own header title is scrolled wholly above the column's top
 * edge and the turn is still in view, a PILL stands at the column's top-left:
 * the trail the page's header draws, then the title, at the range tabs' text
 * size, on one frosted bar a little narrower than the page. Its surface is the
 * range strip's twin — daisyUI 5's `tabs-box` at the `xs` tab — so its fill,
 * its inset shadow, its padding and its corner are the theme's, and Sharp,
 * Default and Rounded move it with the strip. The title is the box's one `tab`.
 *
 * ONE ROW WITH THE RANGE BAR. The part is a row of the pinned range bar's own
 * shape — the plate's `p-1.5` around a `tabs-box` — standing at the column's
 * content top, so on a page frame of `@md` and up the pill and the gathered
 * range tabs and Refresh share one line: the pill at the left, the controls at
 * the right. A bar that shares the row marks its controls with
 * {@link STREAM_PILL_SHARE}; while it rests the row is still the bar's and the
 * pill waits, and once it pins the pill takes the row's free space beside it —
 * its crumbs dropping first, then its title truncating. Below `@md` the
 * controls fill their own row, so the bar pins under the pill's row and the
 * frosted bar grows to hold both lines.
 *
 * IT ENTERS BY TIME, never by scroll (200 ms; at once under reduced motion),
 * and IT TAKES NO ROOM: the row is sticky in the frame's RUN, a box over the
 * page in the page's own grid cell, so nothing in the column moves when the
 * pill comes or goes. The run is the page's first nine tenths: the bar stops
 * there and leaves with its page, never over the line under it, and the next
 * turn's pill takes the same spot once that turn's own title is above the
 * column.
 *
 * "Gone" is read by an `IntersectionObserver` rooted on the column on the
 * heading the frame read off its page — no scroll listener, no layout read
 * while scrolling. The crumbs are read once per crossing off the page header
 * the heading belongs to; a crumb the header routes stays a link (pressing it
 * presses the header's own), and pressing the title scrolls the page's top
 * back into view.
 *
 * THE WAIT IS AN ATTRIBUTE ON THE ROW, never a selector over the turn: a
 * `MutationObserver` on the sharing bar's mark copies its state onto the row.
 * A `:has()` over the turn's article would make it an anchor every node a
 * chart inserts re-styles.
 *
 * THE PAGE'S BUTTONS ARE IN THE BAR: while the bar is drawn, the element that
 * wraps the page's page-level actions — marked `data-stream-bar-actions`, by
 * the page header on its `actions` or by a page on its own wrapper — is MOVED,
 * as the live node it is, into the SEAT at the row's inline end, inside the
 * bar; it is moved back to its exact place when the bar goes, when the band
 * itself goes and when the page replaces or empties it
 * (`util/stream/stream-bar-actions.ts` of packages/ui owns the move, the box
 * left in its place and the form its controls answer to; `stream-bar-seat.ts`
 * which wrapper the seat holds). "Drawn" is the pill on AND the row not still
 * a resting bar's: while the pill waits the buttons stay in their header, so
 * they are never in a seat nobody can see. The seat is a labelled group after
 * the pill, absent until it holds something.
 *
 * REACT DRAWS NOTHING INTO THE SEAT, from the first drawing to the last, and
 * writes none of the attributes that settling the row writes by hand. The seat
 * is released in the cleanup of a layout effect, while the band and its page
 * are still in the document; the cleanup of `useEffect` comes after both have
 * left it, and the buttons with them.
 *
 * Which wrapper, and whether it draws anything, is read when the bar comes and
 * again when the page's marked buttons change — a header drawn late, a slot
 * filled or emptied, a wrapper replaced — off one `MutationObserver` on the
 * page and on the row itself (a seated wrapper is the row's child), filtered
 * to records that touch a marked element; never while scrolling, and never by
 * a selector over the turn.
 *
 * ROOM: the pill gives way first — it shrinks, its crumbs drop, its title
 * truncates — and the seat keeps its buttons whole. Where they are wider than
 * the row less the pill's floor (a phone), the seat is held to that room and
 * scrolls sideways, marked `data-stream-bar-seat-scrolls` only while measured
 * so: a scrolling box clips a layer drawn in place inside it, and a seat with
 * room clips nothing. Buttons that cannot be scrolled are not seated at all,
 * and keep their header: a wrapper that carries such a layer (a focus menu, a
 * dialog drawn in place — one in the top layer rides like any button), and
 * one with a control wider than the room, which a scroll would never show
 * whole (a sliver of a seat beside a sharing bar). Beside a sharing bar on
 * `@md` and up the seat stands before that bar's controls, their reach and
 * the bar's gap away from the row's end.
 *
 * Its style sheet is a module (`stream-turn-band.module.css`): the classes
 * `fc-stream-turn-pill*`, `fc-stream-turn-bar`, `fc-stream-turn-seat`,
 * `fc-stream-pill-row` and `fc-stream-turn-band` and the seat's two motions
 * are this part's alone. The row is the size container which the pill's own
 * rules query.
 */
export function StreamTurnBand({
  heading,
  page,
  title,
  onStand,
}: StreamTurnBandProps) {
  const said = useWords(words);

  /** The heading is above the column's top edge — the pill stands. */
  const [on, setOn] = useState(false);
  /** The trail before the title, read at the last crossing. */
  const [crumbs, setCrumbs] = useState<readonly TurnCrumb[]>([]);
  /** The sharing bar's state as its mark last said it — its pin lets the pill, and the seat, in. */
  const [sharing, setSharing] = useState<string | null>(null);
  /** Counts the changes to the page's marked buttons while the pill stands — each settles the seat again. */
  const [actionsChanged, setActionsChanged] = useState(0);

  const rowRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const seatRef = useRef<HTMLDivElement>(null);

  const columnRef = useRef<HTMLElement>(null);
  /** The controls of a bar that shares the pill's row — `null` on a page without one. */
  const sharerRef = useRef<HTMLElement>(null);
  /** Which of the page's marked wrappers is in the seat. */
  const keptRef = useRef<StreamBarSeat>(null);

  /**
   * THE ROW, SETTLED: the page's buttons in the seat while the bar is drawn
   * and home otherwise, then the room weighed on what the row now holds.
   */
  const settle = useEffectEvent(() => {
    const row = rowRef.current;
    const pill = pillRef.current;
    const text = titleRef.current;
    const seat = seatRef.current;
    const kept = keptRef.current;
    if (!row || !pill || !text || !seat || !kept) return;
    if (on && !waits(pill)) kept.fill(seat, page, heading);
    else kept.empty();
    const sharer = sharerRef.current;
    fit({ row, pill, text, seat, kept, sharer, trail: crumbs.length > 0 });
  });

  /** The heading's report: wholly above the column's top edge — never an empty, undrawn box. */
  const weigh = useEffectEvent((entry: IntersectionObserverEntry) => {
    const gone =
      heading.isConnected &&
      entry.isIntersecting &&
      entry.intersectionRatio >= 0.99 &&
      entry.boundingClientRect.height > 0;
    if (gone) setCrumbs(readTurnCrumbs(heading, title));
    setOn(gone);
  });

  /**
   * What the page and the row just did, heard only while the pill stands — the
   * pill's entry reads the page afresh anyway.
   */
  const hear = useEffectEvent((records: readonly MutationRecord[]) => {
    if (on && keptRef.current?.heard(records))
      setActionsChanged((count) => count + 1);
  });

  // The first effect, so that the others find the seat. The seated buttons' own
  // width (a label that grows, a button that comes) moves the row's room:
  // settled when their box changes.
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (row === null) return;
    const kept = new StreamBarSeat(row, () => settle());
    keptRef.current = kept;
    return () => {
      kept.release();
      keptRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const column = heading.closest(CONTENT_COLUMN);
    const marked = page.querySelector(`[${STREAM_PILL_SHARE}]`);
    const sharer = marked instanceof HTMLElement ? marked : null;
    sharerRef.current = sharer;
    if (
      row === null ||
      !(column instanceof HTMLElement) ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    columnRef.current = column;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry !== undefined) weigh(entry);
      },
      { root: column, rootMargin: ABOVE_TOP, threshold: [0, 1] },
    );
    // THE TURN'S FRAME IS WATCHED TOO: a heading inside a frame drawn under
    // `content-visibility: auto` reports an empty box, which never counts as
    // gone; when the frame comes into view the heading is observed afresh, so
    // its first report is read on the drawn page.
    const frame = heading.closest(TURN);
    const entering = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.unobserve(heading);
        observer.observe(heading);
      },
      { root: column, threshold: 0 },
    );
    const marks = followSharer(row, sharer, setSharing);
    // The page's own buttons, followed: a header drawn late, a slot filled or
    // emptied, a wrapper replaced. Read off the records of the page and of the
    // row (a seated wrapper is the row's child).
    const actions = new MutationObserver((records) => hear(records));
    actions.observe(page, BAR_ACTIONS_CHANGES);
    actions.observe(row, BAR_ACTIONS_CHANGES);
    // The row's room moves with the frame's width and with the sharing bar's
    // gather — settled when either box changes, never while scrolling. The
    // frame's width also decides whether a resting sharer keeps the row and
    // what a page draws at it, so the seat is settled with it.
    const room =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            if (entries.some((entry) => entry.target === row))
              keptRef.current?.reconsider();
            settle();
          });
    room?.observe(row);
    if (sharer !== null) room?.observe(sharer);
    observer.observe(heading);
    if (frame !== null) entering.observe(frame);
    return () => {
      observer.disconnect();
      entering.disconnect();
      room?.disconnect();
      marks.disconnect();
      actions.disconnect();
      // Nothing is known yet of a heading that takes this one's place.
      setOn(false);
    };
  }, [heading, page]);

  // A new trail, the pill's entry or exit, a sharing bar's pin, a change to
  // the page's buttons: the seat is filled or emptied, and the room is
  // weighed again on the drawn row.
  useLayoutEffect(() => {
    settle();
  }, [on, crumbs, sharing, actionsChanged]);

  useLayoutEffect(() => {
    onStand?.(on);
    return () => onStand?.(false);
  }, [on, onStand]);

  /** The page's top back into view, and the keyboard on its heading. */
  function toTop() {
    const column = columnRef.current;
    if (column === null) return;
    const padding = Number.parseFloat(getComputedStyle(column).paddingTop) || 0;
    const top =
      column.scrollTop +
      page.getBoundingClientRect().top -
      column.getBoundingClientRect().top -
      padding;
    column.scrollTo({ top: Math.max(0, top), behavior: motion() });
    if (!heading.hasAttribute("tabindex"))
      heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }

  return (
    <div
      ref={rowRef}
      className={`${styles["fc-stream-turn-band"]} ${styles["fc-stream-pill-row"]} pointer-events-none sticky top-0 z-20 flex h-(--fc-stream-turn-pill-row) min-w-0 shrink-0 items-center gap-2 px-[calc(var(--fc-stream-turn-bar-inset)+var(--spacing)*1.5)] py-1.5`}
      data-stream-turn-pill={on ? "on" : "off"}
      data-testid="stream-turn-pill-row"
    >
      {/* THE BAR: one frosted surface behind the pill and, on a page with a range
          bar, behind its pinned controls too — the resting range plate's own
          material and corner, inset off each side of the row so it is narrower
          than the page's content. It stands and goes with the pill. */}
      <div
        className={`${styles["fc-stream-turn-bar"]} fc-glass pointer-events-auto absolute inset-x-(--fc-stream-turn-bar-inset) top-0`}
        aria-hidden="true"
        data-testid="stream-turn-bar"
      />
      {/* THE PILL: the page header's compact line (trail › title) as its own small
          surface at the column's top-left, the range strip's twin — daisyUI 5's
          `tabs-box` at the `xs` tab, every corner, fill and shadow the theme's.
          Hidden and inert while off. */}
      <div
        ref={pillRef}
        className={`${styles["fc-stream-turn-pill"]} tabs tabs-box tabs-xs pointer-events-auto relative min-w-0 flex-nowrap items-center`}
        aria-hidden={on ? undefined : "true"}
        inert={!on}
        data-testid="stream-turn-pill"
      >
        {crumbs.length > 0 && (
          <ol
            className={`${styles["fc-stream-turn-pill-crumbs"]} text-base-content/60 flex shrink-0 items-center gap-1 ps-1.5 text-xs`}
            data-testid="stream-turn-pill-crumbs"
          >
            {crumbs.map(({ label, link }, index) => (
              <li key={index} className="flex items-center gap-1">
                {link ? (
                  <a
                    className="link link-hover whitespace-nowrap"
                    href={link.href}
                    onClick={(event) => follow(event, link)}
                    data-testid="stream-turn-pill-crumb"
                  >
                    {label}
                  </a>
                ) : (
                  <span
                    className="whitespace-nowrap"
                    data-testid="stream-turn-pill-crumb"
                  >
                    {label}
                  </span>
                )}
                <span
                  className="iconify lucide--chevron-right text-base-content/40 size-3.5 shrink-0"
                  aria-hidden="true"
                />
              </li>
            ))}
          </ol>
        )}
        <button
          type="button"
          className="tab text-base-content min-w-0 shrink flex-nowrap justify-start font-semibold"
          title={title}
          aria-label={said.backToTop(title)}
          onClick={toTop}
          data-testid="stream-turn-pill-title"
        >
          <span ref={titleRef} className="min-w-0 truncate">
            {title}
          </span>
        </button>
      </div>
      {/* THE SEAT: the page's own page-level buttons, moved here as the live nodes
          they are while the bar is drawn, at the row's inline end inside the bar. A
          labelled group AFTER the pill, so the keyboard and a screen reader meet
          the page's title and then its actions; it draws nothing of its own and is
          absent — no box, no gap — until the row is marked as holding them. React
          never gives it a child. */}
      <div
        ref={seatRef}
        className={`${styles["fc-stream-turn-seat"]} pointer-events-auto relative ms-auto min-w-0 shrink-0 items-center`}
        role="group"
        aria-label={said.actions(title)}
        data-testid="stream-turn-seat"
      />
    </div>
  );
}

/** A crumb the header routes: press the header's own link, so its route and state are the header's. */
function follow(event: MouseEvent, link: HTMLAnchorElement) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  link.click();
}

/** The sharing bar's state, copied onto the row: while the bar rests the pill waits. */
function followSharer(
  row: HTMLElement,
  sharer: HTMLElement | null,
  onState: (state: string | null) => void,
): MutationObserver {
  const copy = () => {
    const state = sharer?.getAttribute(STREAM_PILL_SHARE) ?? null;
    row.toggleAttribute(PILL_SHARED, sharer !== null);
    row.toggleAttribute(PILL_WAITS, state === "rest");
    row.toggleAttribute(BAR_JOINED, state === "pinned");
    onState(state);
  };
  const marks = new MutationObserver(copy);
  if (sharer !== null)
    marks.observe(sharer, {
      attributes: true,
      attributeFilter: [STREAM_PILL_SHARE],
    });
  copy();
  return marks;
}

/**
 * Whether the row is still a resting sharer's. A pill that waits is on and
 * unseen, and buttons moved beside it would be buttons nobody can press.
 */
function waits(pill: HTMLElement): boolean {
  return getComputedStyle(pill).getPropertyValue(BAR_WAITS).trim() !== "";
}

/**
 * THE ROOM THE PILL HAS: the sharing bar's controls are its reach from the
 * row's right edge (`--fc-stream-pill-reach`, read only on a page frame of
 * `@md` and up, where they share the row); the sharing bar's plate is the
 * height the frosted bar grows by when that bar pins under the row below
 * `@md` (`--fc-stream-bar-join`); and the crumbs drop whenever the title
 * would not stand whole beside them — beside the seat too, which takes its
 * buttons' width before the pill takes any.
 *
 * THE SEAT'S LAST RESORT is measured on the seat as the stylesheet bounds
 * it: buttons wider than that box make it scroll sideways. It is measured
 * unscrolling each time — so the mark never decides its own measure — and a
 * scroll the reader had made is put back. More than a pixel over, because
 * the two widths are each rounded.
 *
 * BUTTONS THE SEAT COULD NOT SCROLL GO HOME FIRST (`StreamBarSeat.scrollsIn`),
 * before the crumbs are weighed: the pill then has the row to itself, and
 * the seat, absent, measures as nothing over.
 *
 * A seat that COMES to scroll begins at its end: the seat stands at the
 * row's inline end, and a page writes its main action last (Save), so the
 * button cut off is the first one, never that one.
 */
function fit({
  row,
  pill,
  text,
  seat,
  kept,
  sharer,
  trail,
}: {
  row: HTMLElement;
  pill: HTMLElement;
  /** The title's own text, cut with an ellipsis where it has no room. */
  text: HTMLElement;
  seat: HTMLElement;
  kept: StreamBarSeat;
  sharer: HTMLElement | null;
  /** Whether the pill draws crumbs before the title. */
  trail: boolean;
}) {
  const reach =
    sharer === null ? 0 : Math.ceil(sharer.getBoundingClientRect().width);
  const plate = sharer?.parentElement ?? null;
  const join =
    plate === null ? 0 : Math.round(plate.getBoundingClientRect().height);
  row.style.setProperty("--fc-stream-pill-reach", `${String(reach)}px`);
  row.style.setProperty("--fc-stream-bar-join", `${String(join)}px`);
  const scrolling = row.hasAttribute(SEAT_SCROLLS);
  const scrolled = seat.scrollLeft;
  row.removeAttribute(SEAT_SCROLLS);
  if (overflows(seat) && !kept.scrollsIn(seat.clientWidth)) kept.decline();
  pill.removeAttribute(CRUMBS_DROPPED);
  if (trail && text.scrollWidth > text.clientWidth)
    pill.setAttribute(CRUMBS_DROPPED, "");
  if (!overflows(seat)) return;
  row.setAttribute(SEAT_SCROLLS, "");
  seat.scrollLeft = scrolling ? scrolled : seat.scrollWidth;
}

/** Whether `seat` holds more than its box shows — an absent seat holds nothing. */
function overflows(seat: HTMLElement): boolean {
  return seat.scrollWidth - seat.clientWidth > 1;
}

function motion(): ScrollBehavior {
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}
