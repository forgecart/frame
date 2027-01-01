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

/**
 * THE SCROLL CARD: a list that can outgrow its card scrolls inside it, and each
 * end that hides entries fades out and says how many. It takes the size its
 * parent gives it, and `data-hidden-start` and `data-hidden-end` have the counts
 * that are shown, 0 for one that is not.
 *
 * The entries are the caller's: the card keeps no list and counts the elements
 * with `data-dl-scroll-item` by their boxes.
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

  const measure = useCallback(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const startEdge = startEdgeRef.current;
    const endEdge = endEdgeRef.current;
    const startCue = startCueRef.current;
    const endCue = endCueRef.current;
    if (!viewport || !content || !startEdge || !endEdge || !startCue || !endCue)
      return;
    // While the page is hidden no box has a size: the card keeps its numbers.
    if (!hasBox(viewport.getBoundingClientRect())) return;
    const next = read(
      { viewport, content, startEdge, endEdge, startCue, endCue },
      axis,
    );
    setMeasured((before) => (isSame(before, next) ? before : next));
  }, [axis]);

  useLayoutEffect(() => measure(), [measure]);

  // The content's box tells of an entry that comes, goes or grows, and the box
  // of an end of its count: `+10` is wider than `+9` and reaches over more.
  useEffect(() => {
    const observer = new ResizeObserver(() => measure());
    for (const { current: box } of [
      viewportRef,
      contentRef,
      startEdgeRef,
      endEdgeRef,
    ])
      if (box !== null) observer.observe(box);
    return () => observer.disconnect();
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
          onScroll={measure}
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
