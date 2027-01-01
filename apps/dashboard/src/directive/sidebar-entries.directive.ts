"use client";

import { useEffectEvent, useLayoutEffect, useRef } from "react";

import type { OpenEntry } from "../type/sidebar.types.ts";
import { watchMediaQuery } from "../util/media-query-signal.util.ts";

/** What draws the light of the open entry (styles/pages/layout.css). */
const LIGHT = "::before";

/** The way the light takes from one entry to the next. */
const GLIDE = { duration: 320, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)" };

/** What the light stands round: the pill of a tile's icon, or the whole row. */
function litPart(entry: Element): Element {
  return entry.querySelector(".menu-tile-icon") ?? entry;
}

/**
 * THE BOX THE MENU'S ENTRIES SCROLL IN, in the small menu and in the phone's. In a low
 * window they are longer than their room, and on a phone a group's rows open among them. So
 * the box follows one part of the menu at a time and brings it into view: the open page's
 * entry, when the menu is drawn, another page is the open one or the entries change; and a
 * group's rows, when somebody opens them (`follow`).
 *
 * It follows the part through every step of its opening and every change
 * of the room, until somebody moves the box himself: with a wheel, a finger or
 * a key. Then the entries stay where he leaves them.
 *
 * THE LIGHT OF THE OPEN ENTRY glides to the entry opened next. Every entry
 * draws its own; it only starts out from where the last one stood.
 *
 * The box has the class `fc-sidebar-entries`, the ref and the handlers.
 */
export function useSidebarEntries(
  /** Where the open page stands: a new value for every page opened, and when an entry comes or goes. */
  openEntry: OpenEntry | null,
) {
  const box = useRef<HTMLDivElement>(null);
  /** Reports every change in size of the room and of what is followed in it. */
  const sizes = useRef<ResizeObserver | null>(null);
  /** The entry that has the light. */
  const lit = useRef<Element | null>(null);
  /** The person asked their system for less motion. */
  const still = useRef(false);

  /**
   * Scrolls the box just far enough that the part stands clear of both ends,
   * as the browser does it for a focused entry; a part too long for that shows
   * its head. Never `scrollIntoView`: that scrolls every box the part stands
   * in, and what is around the menu must not move.
   */
  function show(part: Element): void {
    if (box.current === null) return;
    const clear = Number.parseFloat(
      getComputedStyle(box.current).scrollPaddingTop,
    );
    const room = box.current.getBoundingClientRect();
    const { top, bottom } = part.getBoundingClientRect();
    const above = top - (room.top + clear);
    const below = bottom - (room.bottom - clear);
    box.current.scrollTop += Math.min(above, Math.max(below, 0));
  }

  /** From now on this part is kept in view; with `null` nothing is. */
  function follow(part: Element | null): void {
    sizes.current?.disconnect();
    if (
      part === null ||
      box.current === null ||
      typeof ResizeObserver === "undefined"
    )
      return;
    // The first report comes at once, before anything is painted.
    sizes.current = new ResizeObserver(() => show(part));
    sizes.current.observe(box.current);
    sizes.current.observe(part);
  }

  /** Lets the light round `open` start out from the entry that had it. It comes up where it belongs when that one is gone. */
  function light(open: Element | null): void {
    const last = lit.current;
    lit.current = open;
    if (open === null || last === null || last === open || still.current)
      return;
    const from = litPart(last).getBoundingClientRect();
    const to = litPart(open).getBoundingClientRect();
    if (from.height === 0 || !last.checkVisibility()) return;
    const start = [
      from.top - to.top,
      to.right - from.right,
      to.bottom - from.bottom,
      from.left - to.left,
    ];
    const inset = [start.map((side) => `${side}px`).join(" "), "0px"];
    litPart(open).animate(
      { inset, opacity: [1, 1] },
      { ...GLIDE, pseudoElement: LIGHT },
    );
  }

  useLayoutEffect(
    () =>
      watchMediaQuery("(prefers-reduced-motion: reduce)", (matches) => {
        still.current = matches;
      }),
    [],
  );

  const onDrawn = useEffectEvent(() => {
    const open = box.current?.querySelector(".active") ?? null;
    light(open);
    follow(open);
  });
  useLayoutEffect(() => {
    onDrawn();
    return () => sizes.current?.disconnect();
  }, [openEntry]);

  const letGo = () => follow(null);
  return {
    box,
    follow,
    onWheel: letGo,
    onTouchMove: letGo,
    onKeyDown: letGo,
  };
}
