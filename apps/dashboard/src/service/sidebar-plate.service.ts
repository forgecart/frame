"use client";

import {
  createContext,
  createElement,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { createStore, useStore, type StoreApi } from "zustand";

import { watchMediaQuery } from "../util/media-query-signal.util.ts";

/** The sidebar's plate. */
const PLATE = "#layout-sidebar";
/** The plate stands BESIDE the content — the stylesheet's own boundary (`theme(--breakpoint-lg)`). */
const BESIDE = "not all and (max-width: 64rem)";
/** The window is as narrow as a phone's — `max-sm` in the stylesheets. */
const PHONE = "not all and (min-width: 40rem)";
/** What the keyboard lands on when the plate is brought forward for it. */
const FIRST_STOP = "a[href], button:not([disabled])";

interface SidebarPlateState {
  /** The menu stands on a plate beside the content; `false` where it rises out of the command bar. */
  beside: boolean;
  /** The command bar has room for its box alone: what stands beside that box elsewhere is in the menu. */
  onPhone: boolean;
  /** The menu was asked for. */
  opened: boolean;
  /** The menu over the command bar opens, or closes. */
  show(shown: boolean): void;
  /** The bar's button: the menu comes, or goes. */
  toggle(): void;
  /** The keyboard goes to the plate's first control — for a merchant who came to it with a key. */
  focus(): void;
}

/** The menu stands open over the command bar. */
function isShown({
  beside,
  opened,
}: Pick<SidebarPlateState, "beside" | "opened">): boolean {
  return opened && !beside;
}

/** It begins with what a desktop has: the server knows no width. */
function createSidebarPlateStore(): StoreApi<SidebarPlateState> {
  return createStore<SidebarPlateState>()((set, get) => ({
    beside: true,
    onPhone: false,
    opened: false,
    show: (shown) => set({ opened: shown }),
    toggle: () => get().show(!isShown(get())),
    focus: () =>
      document
        .querySelector<HTMLElement>(`${PLATE} :is(${FIRST_STOP})`)
        ?.focus(),
  }));
}

const SidebarPlateContext = createContext<StoreApi<SidebarPlateState> | null>(
  null,
);

/**
 * WHERE THE MENU STANDS, AS STATE, for the menu and the command bar inside it.
 *
 * BESIDE THE CONTENT (from `lg`) it is the small menu on the sidebar's plate, and always stands
 * there, from the window's top to its foot. Below `lg` there is no room for a plate: the same
 * menu rises out of the command bar when it is asked for, and is closed until then (`shown`).
 *
 * This is the one place that knows the rule, so whoever needs the answer — the bar's
 * button and its `aria-expanded`, the sidebar, what gives way to the open menu — reads
 * `beside` and `shown`.
 *
 * ON A PHONE (below `sm`, `onPhone`) that menu holds what stands beside the bar's box as well.
 * The bar keeps its room for the box one types in.
 *
 * A WINDOW THAT CROSSES between the two widths leaves no menu open behind it. Nor does the window's
 * way back: it brings another page, and the menu goes.
 */
export function SidebarPlateProvider({ children }: { children?: ReactNode }) {
  const [store] = useState(createSidebarPlateStore);

  useLayoutEffect(() => {
    const stops = [
      watchMediaQuery(BESIDE, (beside) =>
        store.setState({ beside, opened: false }),
      ),
      watchMediaQuery(PHONE, (onPhone) => store.setState({ onPhone })),
    ];
    // Here and not in the menu: the router of the pages lets nobody hear this after it, and what
    // stands inside it begins to listen before it does.
    const onBack = () => store.getState().show(false);
    window.addEventListener("popstate", onBack, { capture: true });
    return () => {
      for (const stop of stops) stop();
      window.removeEventListener("popstate", onBack, { capture: true });
    };
  }, [store]);

  return createElement(SidebarPlateContext, { value: store }, children);
}

/** Where the menu stands, whether it is open, and the way to open and close it. */
export function useSidebarPlate() {
  const store = useContext(SidebarPlateContext);
  if (store === null)
    throw new Error("useSidebarPlate() needs a SidebarPlateProvider.");
  const state = useStore(store);
  return {
    beside: state.beside,
    onPhone: state.onPhone,
    shown: isShown(state),
    show: state.show,
    toggle: state.toggle,
    focus: state.focus,
  };
}
