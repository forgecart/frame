"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { useStore } from "zustand";

import { takeEscape } from "@frame/ui/util/take-escape.ts";

import { useSidebarFlyout } from "../service/sidebar-flyout.service.ts";
import type { MenuPopoutParts } from "../type/sidebar.types.ts";

/** What the up and down arrows walk: the rows of a menu, and the parts of a choice in one of them. */
const ROWS = '[role^="menuitem"]';
/** The parts of a choice. A menu has one choice at most. */
const CHOICE = '[role="menuitemradio"]';

/**
 * A MENU THAT POPS OUT OF ITS BUTTON: a group of the small sidebar, and the
 * profile menu wherever its button stands. Which menu is open, and the
 * pointer's timing, are the store's (service/sidebar-flyout.service.ts).
 *
 * THE POP-OUT stands in the top layer, so neither the plate's scroller nor the
 * content column cuts it, and is anchored to its button
 * (styles/pages/layout.css).
 *
 * BESIDE THE SMALL PLATE a pointer at rest opens it, and a press holds it open.
 * Above or below its button a press alone opens it, and takes the focus to its
 * first row.
 *
 * A BUTTON THAT LEADS TO A PAGE of its own is a link: a press opens that page and
 * closes the pop-out, which does not come back before the pointer has left the
 * button. A finger does not hover, so its press opens the page and the pop-out.
 *
 * THE KEYBOARD opens it on its first row, with Enter, Space or the arrow that
 * leads to it; on a link Enter opens the page, and the arrow alone the pop-out.
 * The up and down arrows walk the rows, Home and End go to the
 * first and the last, the side arrows go between the parts of a choice. Escape
 * closes it and goes back to the button, beside the plate the left arrow does
 * too, and leaving it by Tab closes it.
 *
 * ESCAPE IS THE OPEN MENU'S ALONE, wherever the focus is ({@link takeEscape}): a
 * pointer at rest leaves it where it was, in the chat's box or on the page.
 *
 * It goes with the part that uses it, and takes an open pop-out with it.
 */
export function useMenuPopout(parts: MenuPopoutParts) {
  const flyouts = useSidebarFlyout();
  const opened = useStore(flyouts, ({ open }) => open === parts.name());

  /** What came to the button last was a finger, and no key was pressed since. */
  const byFinger = useRef(false);
  /** The pop-out was opened to be walked: the focus goes to its first row once it is drawn. */
  const entering = useRef(false);

  const isOpen = () => flyouts.getState().open === parts.name();
  const close = () => flyouts.getState().close();

  function rows(): HTMLElement[] {
    const popout = parts.popout();
    return popout === undefined
      ? []
      : Array.from(popout.querySelectorAll<HTMLElement>(ROWS));
  }

  function holds(target: EventTarget | null): boolean {
    return target instanceof Node && parts.host()?.contains(target) === true;
  }

  /** The pop-out closes, and a focus inside it goes back to the button. */
  function leave(): void {
    if (parts.popout()?.matches(":focus-within")) parts.button().focus();
    close();
  }

  /** The pop-out is open and held, and the focus goes to its first row. */
  function enter(): void {
    flyouts.getState().hold(parts.name());
    if (parts.popout() === undefined) entering.current = true;
    else rows().at(0)?.focus();
  }

  /** The next row, or the one before; from the button the first or the last, and round at either end. */
  function walk(step: 1 | -1): void {
    const all = rows();
    const from = all.findIndex((row) => row.matches(":focus"));
    const to = step === 1 ? from + 1 : Math.max(from, 0) - 1;
    (all.at(to) ?? all.at(0))?.focus();
  }

  /** From one part of a choice to the next, and round; `false` while the focus is on none. */
  function choose(step: 1 | -1): boolean {
    const choice = rows().filter((row) => row.matches(CHOICE));
    const from = choice.findIndex((part) => part.matches(":focus"));
    if (from === -1) return false;
    choice.at((from + step) % choice.length)?.focus();
    return true;
  }

  /** The left arrow leads from the pop-out back to the plate it stands beside. */
  function backOut(): boolean {
    if (!parts.beside()) return false;
    leave();
    return true;
  }

  /** Does what the key asks for here; `false` when that is nothing. */
  function answers(key: string): boolean {
    const leadsIn = parts.beside() ? "ArrowRight" : "ArrowDown";
    if (key === leadsIn && parts.button().matches(":focus")) {
      enter();
      return true;
    }
    if (!isOpen()) return false;
    switch (key) {
      case "ArrowDown":
        walk(1);
        return true;
      case "ArrowUp":
        walk(-1);
        return true;
      case "Home":
        rows().at(0)?.focus();
        return true;
      case "End":
        rows().at(-1)?.focus();
        return true;
      case "ArrowRight":
        return choose(1);
      case "ArrowLeft":
        return choose(-1) || backOut();
      default:
        return false;
    }
  }

  /** The link was pressed. With a key held the page opens elsewhere, and here all stays as it is. */
  function onLinkPress(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    if (event.detail > 0 && byFinger.current) {
      flyouts.getState().press(parts.name());
      return;
    }
    close();
  }

  // A manual popover is in the top layer only after `showPopover`, and what is
  // not shown yet takes no focus: the order of the two counts. A DOM without the
  // popover API draws it in place, as any box.
  const onDrawn = useEffectEvent(() => {
    const popout = parts.popout();
    if (typeof popout?.showPopover === "function") popout.showPopover();
    if (entering.current) rows().at(0)?.focus();
    entering.current = false;
  });
  useLayoutEffect(() => {
    if (opened) onDrawn();
  }, [opened]);

  /** While the pop-out is open, a press anywhere but on it and its button closes it. */
  const onPressAnywhere = useEffectEvent((event: Event) => {
    if (!holds(event.target)) close();
  });
  /**
   * A press into a frame, the shop's or an e-mail's, never reaches the page: the
   * window alone says that the focus went, and the frame has it. The window
   * going behind another app closes nothing.
   */
  const onWindowBlur = useEffectEvent(() => {
    if (document.activeElement instanceof HTMLIFrameElement) close();
  });
  useEffect(() => {
    if (!opened) return;
    const hearPress = (event: Event) => onPressAnywhere(event);
    const hearBlur = () => onWindowBlur();
    document.addEventListener("pointerdown", hearPress);
    window.addEventListener("blur", hearBlur);
    return () => {
      document.removeEventListener("pointerdown", hearPress);
      window.removeEventListener("blur", hearBlur);
    };
  }, [opened]);

  const isMine = useEffectEvent(isOpen);
  const onEscape = useEffectEvent(leave);
  useEffect(
    () =>
      takeEscape(
        document,
        () => isMine(),
        () => onEscape(),
      ),
    [],
  );

  // Where the window crosses between the menu beside the page and the phone's, the one
  // goes and the other comes: a pop-out that went while it was open does not come back open.
  const onGone = useEffectEvent(() => {
    if (isOpen()) close();
  });
  useLayoutEffect(() => () => onGone(), []);

  return {
    opened,

    /** A press that came from the keyboard, a click with no pointer detail, always goes to the first row. */
    onPress(event: MouseEvent): void {
      if (parts.leads()) {
        onLinkPress(event);
        return;
      }
      if (event.detail === 0) {
        enter();
        return;
      }
      flyouts.getState().press(parts.name());
      if (isOpen() && !parts.beside()) enter();
    },

    /** A finger does not hover: for touch the press is everything. */
    onPointerEnter(event: PointerEvent): void {
      byFinger.current = event.pointerType === "touch";
      if (parts.beside() && !byFinger.current)
        flyouts.getState().enter(parts.name(), event);
    },

    onPointerLeave(event: PointerEvent): void {
      if (event.pointerType !== "touch") flyouts.getState().leave();
    },

    /** The pointer is on the pop-out: it stays. */
    onPointerStay(): void {
      flyouts.getState().stay();
    },

    onKey(event: KeyboardEvent): void {
      byFinger.current = false;
      if (event.altKey || event.ctrlKey || event.metaKey || !answers(event.key))
        return;
      event.preventDefault();
      event.stopPropagation();
    },

    /**
     * The focus went on past the last row, or back past the button. After a finger's press it is
     * the page just opened that takes the focus, and the pop-out stays.
     */
    onFocusOut(event: FocusEvent): void {
      if (!isOpen() || byFinger.current) return;
      if (event.relatedTarget === null || holds(event.relatedTarget)) return;
      close();
    },

    leave,
  };
}
