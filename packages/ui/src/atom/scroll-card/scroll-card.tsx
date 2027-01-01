"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import type {
  ScrollCardAxis,
  ScrollCardSpan,
} from "../../type/scroll-card.types.ts";
import { useWords } from "../../words/words.ts";
import styles from "./scroll-card.module.css";
import { words } from "./words.ts";

/** How a caller marks the elements that the card counts. */
const ITEM_SELECTOR = "[data-dl-scroll-item]";

/** How a caller marks the one element that the card keeps in sight. */
const KEPT_ATTRIBUTE = "data-dl-scroll-keep";

/** An edge within one pixel of a line is on it: a part of a pixel never hides an entry. */
const EDGE_TOLERANCE_PX = 1;

/** The least one press scrolls, as a share of the scrolling box: for a card too short for its two insets. */
const MIN_PAGE_RATIO = 0.5;

/** What the card draws from, as last measured. */
interface Measured {
  /** Entries that reach past the inner edge of each count. */
  readonly pastStart: number;
  readonly pastEnd: number;
  /** The list is scrolled the whole depth of an end past it: its count has a clear strip to stand on. */
  readonly deepStart: boolean;
  readonly deepEnd: boolean;
  /** How deep each end fades, in px. */
  readonly fadeStart: number;
  readonly fadeEnd: number;
  /** The scrollbar's lane across the list, in px: an end stops short of it. */
  readonly gutter: number;
}

const NOT_MEASURED: Measured = {
  pastStart: 0,
  pastEnd: 0,
  deepStart: false,
  deepEnd: false,
  fadeStart: 0,
  fadeEnd: 0,
  gutter: 0,
};

/** The marked entry, as last read. */
interface Kept {
  element: Element | null;
  /** It stood in sight: a change of size may not take it away, a scroll of the person may. */
  held: boolean;
  /** How long the boxes of the card were at that reading. */
  lengths: readonly number[];
}

/**
 * THE SCROLL CARD: a list that can outgrow its card scrolls inside it, and each
 * end that hides entries fades out and says how many. It takes the size its
 * parent gives it, and `data-hidden-start` and `data-hidden-end` have the counts
 * that are shown, 0 for one that is not.
 *
 * The entries are the caller's: the card keeps no list and counts the elements
 * with `data-dl-scroll-item` by their boxes.
 *
 * One element inside it may have `data-dl-scroll-keep`, for example the entry of
 * the open page. The card scrolls itself, and nothing around it, until that one
 * is in sight: when it is drawn, when the mark moves, and when its size changes
 * while the entry was in sight. One that a person scrolled away stays away until
 * the mark moves.
 *
 * @example
 * <ScrollCard className="h-80" itemWord="section" itemsWord="sections">
 *   {sections.map(({ name, href }) => (
 *     <a key={href} className="block" href={href} data-dl-scroll-item>{name}</a>
 *   ))}
 * </ScrollCard>
 */
export function ScrollCard({
  axis = "vertical",
  itemWord = "item",
  itemsWord = "items",
  className = "",
  children,
}: {
  axis?: ScrollCardAxis;
  /** What the names of the counts call one entry, and many: "3 more cards, scroll down". */
  itemWord?: string;
  itemsWord?: string;
  className?: string;
  children?: ReactNode;
}) {
  const said = useWords(words);
  const [measured, setMeasured] = useState(NOT_MEASURED);
  const { pastStart, pastEnd, fadeStart, fadeEnd, gutter } = measured;
  const hiddenStart = measured.deepStart ? pastStart : 0;
  const hiddenEnd = measured.deepEnd ? pastEnd : 0;

  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const startEdgeRef = useRef<HTMLDivElement>(null);
  const endEdgeRef = useRef<HTMLDivElement>(null);
  const startCueRef = useRef<HTMLButtonElement>(null);
  const endCueRef = useRef<HTMLButtonElement>(null);

  // It draws nothing, so it is no state.
  const keptRef = useRef<Kept>({ element: null, held: false, lengths: [] });

  /** Measures the card, once `follow` has seen to the marked entry. */
  const measure = useCallback(
    (follow?: (kept: Kept, boxes: Boxes, axis: ScrollCardAxis) => void) => {
      const viewport = viewportRef.current;
      const content = contentRef.current;
      const startEdge = startEdgeRef.current;
      const endEdge = endEdgeRef.current;
      const startCue = startCueRef.current;
      const endCue = endCueRef.current;
      if (
        !viewport ||
        !content ||
        !startEdge ||
        !endEdge ||
        !startCue ||
        !endCue
      )
        return;
      // While the page or the card is hidden no box has a size: the card keeps
      // its numbers, and what it knows of the marked entry.
      if (!hasBox(viewport.getBoundingClientRect())) return;
      const boxes = { viewport, content, startEdge, endEdge, startCue, endCue };
      follow?.(keptRef.current, boxes, axis);
      const next = read(boxes, axis);
      setMeasured((before) => (isSame(before, next) ? before : next));
    },
    [axis],
  );

  useLayoutEffect(() => measure(), [measure]);

  // The content's box tells of an entry that comes, goes or grows, and the box
  // of an end of its count: `+10` is wider than `+9` and reaches over more.
  // A mark that moves changes no box.
  useEffect(() => {
    const resizes = new ResizeObserver(() => measure(followSize));
    for (const { current: box } of [
      viewportRef,
      contentRef,
      startEdgeRef,
      endEdgeRef,
    ])
      if (box !== null) resizes.observe(box);
    const marks = new MutationObserver(() => measure(followMark));
    if (contentRef.current !== null)
      marks.observe(contentRef.current, {
        attributes: true,
        attributeFilter: [KEPT_ATTRIBUTE],
        childList: true,
        subtree: true,
      });
    measure(followMark);
    return () => {
      resizes.disconnect();
      marks.disconnect();
    };
  }, [measure]);

  function page(toward: "start" | "end") {
    if (viewportRef.current !== null)
      scrollOnePage(viewportRef.current, axis, toward);
  }

  const vertical = axis === "vertical";
  const startItems = pastStart === 1 ? itemWord : itemsWord;
  const endItems = pastEnd === 1 ? itemWord : itemsWord;
  const startLabel = vertical
    ? said.above(pastStart, startItems)
    : said.back(pastStart, startItems);
  const endLabel = vertical
    ? said.below(pastEnd, endItems)
    : said.forward(pastEnd, endItems);
  const startIcon = vertical ? "lucide--chevron-up" : "lucide--chevron-left";
  const endIcon = vertical ? "lucide--chevron-down" : "lucide--chevron-right";
  const lengths = {
    "--dl-scroll-card-gutter": `${gutter}px`,
    "--dl-scroll-card-fade-start": `${fadeStart}px`,
    "--dl-scroll-card-fade-end": `${fadeEnd}px`,
  } as CSSProperties;

  return (
    <div
      className={`flex min-h-0 min-w-0 flex-col ${styles["dl-scroll-card"]} ${className}`}
      data-axis={axis}
      data-hidden-start={hiddenStart}
      data-hidden-end={hiddenEnd}
    >
      {/* The counts stand beside the scrolling box and never in it: there, Tab
          onto one would scroll the list. */}
      <div
        className={`${styles["dl-scroll-card-frame"]} relative flex min-h-0 min-w-0 flex-1 flex-col`}
        style={lengths}
      >
        <div
          ref={startEdgeRef}
          className={`${styles["dl-scroll-card-edge"]} ${styles["dl-scroll-card-edge-start"]}`}
          data-shown={hiddenStart > 0 ? "" : undefined}
        >
          <button
            ref={startCueRef}
            type="button"
            className={`${styles["dl-scroll-card-more"]} text-base-content/70 hover:text-base-content`}
            aria-label={startLabel}
            title={startLabel}
            onClick={() => page("start")}
            data-testid="dl-scroll-card-more-start"
          >
            <span
              className={`iconify ${startIcon} size-4`}
              aria-hidden="true"
            />
            <span className="badge badge-sm rounded-selector tabular-nums">
              {pastStart}
            </span>
          </button>
        </div>

        <div
          ref={viewportRef}
          className={`${styles["dl-scroll-card-viewport"]} min-h-0 min-w-0 flex-1`}
          onScroll={() => measure(followScroll)}
          data-testid="dl-scroll-card-viewport"
        >
          <div ref={contentRef} className={styles["dl-scroll-card-content"]}>
            {children}
          </div>
        </div>

        <div
          ref={endEdgeRef}
          className={`${styles["dl-scroll-card-edge"]} ${styles["dl-scroll-card-edge-end"]}`}
          data-shown={hiddenEnd > 0 ? "" : undefined}
        >
          <button
            ref={endCueRef}
            type="button"
            className={`${styles["dl-scroll-card-more"]} text-base-content/70 hover:text-base-content`}
            aria-label={endLabel}
            title={endLabel}
            onClick={() => page("end")}
            data-testid="dl-scroll-card-more-end"
          >
            <span className="badge badge-sm rounded-selector tabular-nums">
              {`+${pastEnd}`}
            </span>
            <span className={`iconify ${endIcon} size-4`} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** The elements whose boxes decide what the card shows. */
interface Boxes {
  /** The box that scrolls. */
  readonly viewport: HTMLElement;
  readonly content: HTMLElement;
  /** Always laid out: how deep each end may fade. */
  readonly startEdge: HTMLElement;
  readonly endEdge: HTMLElement;
  /** Always laid out: the inner edge that an entry is counted past. */
  readonly startCue: HTMLElement;
  readonly endCue: HTMLElement;
}

/**
 * An end fades as deep as the list is scrolled past it and no deeper than its
 * box, and its count is shown once it is that deep. A count has every entry that
 * reaches past its inner edge; one that reaches past both counts at the start alone.
 */
function read(boxes: Boxes, axis: ScrollCardAxis): Measured {
  const { viewport } = boxes;
  const offset = offsetOf(viewport, axis);
  const rest = Math.max(0, scrollRange(viewport, axis) - offset);
  const startDepth = lengthOf(boxes.startEdge, axis);
  const endDepth = lengthOf(boxes.endEdge, axis);
  const startLine = spanOf(boxes.startCue, axis).end;
  const endLine = spanOf(boxes.endCue, axis).start;
  const items = itemSpans(boxes.content, axis);
  const before = items.filter(
    (box) => box.start < startLine - EDGE_TOLERANCE_PX,
  );
  const after = items.filter(
    (box) =>
      box.start >= startLine - EDGE_TOLERANCE_PX &&
      box.end > endLine + EDGE_TOLERANCE_PX,
  );
  return {
    pastStart: before.length,
    pastEnd: after.length,
    deepStart: offset >= startDepth - EDGE_TOLERANCE_PX,
    deepEnd: rest >= endDepth - EDGE_TOLERANCE_PX,
    fadeStart: Math.min(offset, startDepth),
    fadeEnd: Math.min(rest, endDepth),
    gutter: gutterOf(viewport, axis),
  };
}

function isSame(one: Measured, other: Measured): boolean {
  return (
    one.pastStart === other.pastStart &&
    one.pastEnd === other.pastEnd &&
    one.deepStart === other.deepStart &&
    one.deepEnd === other.deepEnd &&
    one.fadeStart === other.fadeStart &&
    one.fadeEnd === other.fadeEnd &&
    one.gutter === other.gutter
  );
}

/** Looks for the mark again. A newly marked entry is shown also when the last one was out of sight. */
function followMark(kept: Kept, boxes: Boxes, axis: ScrollCardAxis) {
  const marked = boxes.content.querySelector(`[${KEPT_ATTRIBUTE}]`);
  if (marked === kept.element) return;
  kept.element = marked;
  showKept(kept, boxes, axis);
  readKept(kept, boxes, axis);
}

/** After a change of size. The mark can have moved while the card was hidden, so it is looked for first. */
function followSize(kept: Kept, boxes: Boxes, axis: ScrollCardAxis) {
  followMark(kept, boxes, axis);
  followBoxes(kept, boxes, axis);
}

/**
 * The browser tells of a scroll a frame later and ahead of that frame's sizes. So
 * while the card changes its size over many frames, a scroll finds the entry out
 * of its place before the new size was heard: only one that finds the boxes as
 * they were last read says where the person left the entry.
 */
function followScroll(kept: Kept, boxes: Boxes, axis: ScrollCardAxis) {
  if (boxesChanged(kept, boxes, axis)) followBoxes(kept, boxes, axis);
  else readKept(kept, boxes, axis);
}

/** An entry that stood in sight is shown again, and one that was scrolled away is left there. */
function followBoxes(kept: Kept, boxes: Boxes, axis: ScrollCardAxis) {
  if (kept.held) showKept(kept, boxes, axis);
  readKept(kept, boxes, axis);
}

/** Reads whether the marked entry stands where `showKept` leaves it, and how long the boxes are meanwhile. */
function readKept(kept: Kept, boxes: Boxes, axis: ScrollCardAxis) {
  kept.lengths = boxLengths(boxes, axis);
  kept.held =
    kept.element !== null && shiftFor(kept.element, boxes, axis) === 0;
}

/** Any difference counts: a card that follows a slow scroll changes by a part of a pixel in a frame. */
function boxesChanged(kept: Kept, boxes: Boxes, axis: ScrollCardAxis): boolean {
  const lengths = boxLengths(boxes, axis);
  return (
    lengths.length !== kept.lengths.length ||
    lengths.some((length, index) => length !== kept.lengths[index])
  );
}

function boxLengths(
  { viewport, content, startEdge, endEdge }: Boxes,
  axis: ScrollCardAxis,
): readonly number[] {
  return [viewport, content, startEdge, endEdge].map((box) =>
    lengthOf(box, axis),
  );
}

/**
 * Never `scrollIntoView`: that scrolls the page around the card too. And at once,
 * whatever the style sheet says: a glide would trail a card that changes its size.
 */
function showKept({ element }: Kept, boxes: Boxes, axis: ScrollCardAxis) {
  if (element === null) return;
  const by = shiftFor(element, boxes, axis);
  if (by === 0) return;
  if (axis === "vertical") {
    boxes.viewport.scrollBy({ top: by, behavior: "instant" });
    return;
  }
  boxes.viewport.scrollBy({ left: by, behavior: "instant" });
}

/**
 * How far the list has to scroll for an element to stand clear of both ends, each
 * as deep as it is laid out, and no further than the list goes: where it ends,
 * nothing fades. An element that is not drawn has no box and asks for no scroll;
 * it is shown when its box comes.
 */
function shiftFor(
  element: Element,
  boxes: Boxes,
  axis: ScrollCardAxis,
): number {
  const rect = element.getBoundingClientRect();
  if (!hasBox(rect)) return 0;
  const view = spanOf(boxes.viewport, axis);
  const clear: ScrollCardSpan = {
    start: view.start + lengthOf(boxes.startEdge, axis),
    end: view.end - lengthOf(boxes.endEdge, axis),
  };
  const offset = offsetOf(boxes.viewport, axis);
  const rest = Math.max(0, scrollRange(boxes.viewport, axis) - offset);
  const by = Math.min(
    Math.max(shiftInto(span(rect, axis), clear), -offset),
    rest,
  );
  return Math.abs(by) <= EDGE_TOLERANCE_PX ? 0 : by;
}

/** The least move that brings a box into a span, and to its middle where the span is the shorter of the two. */
function shiftInto(box: ScrollCardSpan, into: ScrollCardSpan): number {
  if (into.end - into.start < box.end - box.start)
    return (box.start + box.end - into.start - into.end) / 2;
  if (box.start < into.start) return box.start - into.start;
  if (box.end > into.end) return box.end - into.end;
  return 0;
}

/**
 * One page is the scrolling box less its two insets, so nothing is scrolled past
 * unseen, and at least half of the box. The style sheet says whether it glides.
 */
function scrollOnePage(
  viewport: HTMLElement,
  axis: ScrollCardAxis,
  toward: "start" | "end",
) {
  const style = getComputedStyle(viewport);
  const sign = toward === "end" ? 1 : -1;
  if (axis === "vertical") {
    const length = pageLength(
      viewport.clientHeight,
      style.scrollPaddingTop,
      style.scrollPaddingBottom,
    );
    viewport.scrollBy({ top: sign * length });
    return;
  }
  const length = pageLength(
    viewport.clientWidth,
    style.scrollPaddingLeft,
    style.scrollPaddingRight,
  );
  viewport.scrollBy({ left: sign * length });
}

function pageLength(
  viewportLength: number,
  insetStart: string,
  insetEnd: string,
): number {
  const clear = viewportLength - lengthPx(insetStart) - lengthPx(insetEnd);
  return Math.max(clear, viewportLength * MIN_PAGE_RATIO);
}

/** A computed length in px; `auto` is no inset. */
function lengthPx(length: string): number {
  if (!length.endsWith("px")) return 0;
  return Number.parseFloat(length);
}

/** An entry that is not drawn has no box, and nobody could scroll to it. */
function itemSpans(
  content: HTMLElement,
  axis: ScrollCardAxis,
): ScrollCardSpan[] {
  return Array.from(content.querySelectorAll(ITEM_SELECTOR), (item) =>
    item.getBoundingClientRect(),
  )
    .filter(hasBox)
    .map((rect) => span(rect, axis));
}

function hasBox(rect: DOMRect): boolean {
  return rect.width > 0 || rect.height > 0;
}

/** How far the list is scrolled along the axis, in px. */
function offsetOf(viewport: HTMLElement, axis: ScrollCardAxis): number {
  return Math.max(
    0,
    axis === "vertical" ? viewport.scrollTop : viewport.scrollLeft,
  );
}

/** How far the list can be scrolled along the axis, in px. */
function scrollRange(viewport: HTMLElement, axis: ScrollCardAxis): number {
  if (axis === "vertical") return viewport.scrollHeight - viewport.clientHeight;
  return viewport.scrollWidth - viewport.clientWidth;
}

function spanOf(box: HTMLElement, axis: ScrollCardAxis): ScrollCardSpan {
  return span(box.getBoundingClientRect(), axis);
}

function lengthOf(box: HTMLElement, axis: ScrollCardAxis): number {
  const { start, end } = spanOf(box, axis);
  return end - start;
}

function span(rect: DOMRect, axis: ScrollCardAxis): ScrollCardSpan {
  if (axis === "vertical") return { start: rect.top, end: rect.bottom };
  return { start: rect.left, end: rect.right };
}

/** The scrollbar's lane: the scrolling box less the part its content can use. */
function gutterOf(viewport: HTMLElement, axis: ScrollCardAxis): number {
  if (axis === "vertical")
    return Math.max(0, viewport.offsetWidth - viewport.clientWidth);
  return Math.max(0, viewport.offsetHeight - viewport.clientHeight);
}
