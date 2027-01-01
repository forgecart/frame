"use client";

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createStore, type StoreApi } from "zustand";

import type { PointerPlace } from "../type/sidebar.types.ts";

/** How long the pointer rests on a tile before its pop-out opens: one passing by opens nothing. */
export const FLYOUT_OPEN_MS = 80;
/** How long a pop-out stays after the pointer has left both it and its tile. */
export const FLYOUT_CLOSE_MS = 200;
/** How far back the pointer's direction is read. */
const TRAIL_MS = 60;

interface SidebarFlyoutState {
  /** The open menu: a group's label, or the profile menu's name; `null` while none is open. */
  readonly open: string | null;
  /** The pointer came onto a menu's tile. */
  enter(menu: string, place: PointerPlace): void;
  /** The pointer is on the pop-out: whatever was about to happen does not. */
  stay(): void;
  /** The pointer left a tile or the pop-out. */
  leave(): void;
  /** A menu's button was pressed: its pop-out is held open, and the press after that closes it. */
  press(menu: string): void;
  /** Open and held, whatever the pointer does. */
  hold(menu: string): void;
  close(): void;
  /**
   * The pointer moved over the plate or the pop-out. On its way to an open one it
   * has the whole time again with every step.
   */
  moved(place: PointerPlace): void;
}

/**
 * WHICH MENU OF THE SIDEBAR IS OPEN — one at a time: a group of the small
 * sidebar, by its label, or the profile menu. Each menu has a store of its own,
 * so the choice and its clock end with it when the window gets narrow.
 *
 * THE POINTER opens a tile's pop-out after a short rest and closes it a moment
 * after it has left both the tile and the pop-out; while one is open, the next
 * tile's opens at once. A press or a key HOLDS the pop-out: the pointer leaving
 * it then closes nothing.
 *
 * A POINTER ON ITS WAY TO THE POP-OUT crosses the tiles above or below the open
 * one, and a pop-out as tall as the plate asks for a steep way. While the
 * pointer heads there nothing switches and nothing closes, however long the way
 * takes: only once it rests or turns aside does the time run out.
 */
function createSidebarFlyoutStore(): StoreApi<SidebarFlyoutState> {
  return createStore<SidebarFlyoutState>()((set, get) => {
    let held = false;
    let clock: ReturnType<typeof setTimeout> | undefined;
    /** What happens when the clock runs out; `null` while it stands. */
    let due: (() => void) | null = null;
    /** The pointer's last noted place, and the one before it. */
    let last: PointerPlace | null = null;
    let before: PointerPlace | null = null;

    function stay(): void {
      clearTimeout(clock);
      due = null;
    }

    function show(menu: string, isHeld: boolean): void {
      stay();
      held = isHeld;
      set({ open: menu });
    }

    function close(): void {
      stay();
      held = false;
      set({ open: null });
    }

    function after(ms: number, run: () => void): void {
      stay();
      due = run;
      clock = setTimeout(run, ms);
    }

    /** The pages open to the right: a pointer going there gains at least a fifth as much width as height. */
    function headsForPages(place: PointerPlace): boolean {
      if (before === null) return false;
      const right = place.clientX - before.clientX;
      return right > 0 && right * 5 > Math.abs(place.clientY - before.clientY);
    }

    return {
      open: null,
      enter(menu, place) {
        stay();
        const { open } = get();
        if (open === menu) return;
        if (open !== null && !headsForPages(place)) {
          show(menu, false);
          return;
        }
        after(open === null ? FLYOUT_OPEN_MS : FLYOUT_CLOSE_MS, () =>
          show(menu, false),
        );
      },
      stay,
      leave() {
        stay();
        if (get().open === null || held) return;
        after(FLYOUT_CLOSE_MS, close);
      },
      press(menu) {
        if (held && get().open === menu) {
          close();
          return;
        }
        show(menu, true);
      },
      hold: (menu) => show(menu, true),
      close,
      moved(place) {
        if (last !== null && place.timeStamp - last.timeStamp < TRAIL_MS)
          return;
        before = last;
        last = place;
        if (due === null || get().open === null || !headsForPages(place))
          return;
        after(FLYOUT_CLOSE_MS, due);
      },
    };
  });
}

const SidebarFlyoutContext = createContext<StoreApi<SidebarFlyoutState> | null>(
  null,
);

/** Keeps which pop-out is open for the one menu inside it. */
export function SidebarFlyoutProvider({ children }: { children?: ReactNode }) {
  const [store] = useState(createSidebarFlyoutStore);
  useEffect(() => () => store.getState().stay(), [store]);
  return createElement(SidebarFlyoutContext, { value: store }, children);
}

/** The store of the menu around: an event asks it for what is open at that moment, which may be newer than what is drawn. */
export function useSidebarFlyout(): StoreApi<SidebarFlyoutState> {
  const store = useContext(SidebarFlyoutContext);
  if (store === null)
    throw new Error("A pop-out of the menu needs a SidebarFlyoutProvider.");
  return store;
}
