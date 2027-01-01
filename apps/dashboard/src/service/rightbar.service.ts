"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { createStore, useStore, type StoreApi } from "zustand";

interface RightbarState {
  readonly isOpen: boolean;
  open(): void;
  /** What the drawer's own checkbox says after its overlay toggled it. */
  set(open: boolean): void;
}

function createRightbarStore(): StoreApi<RightbarState> {
  return createStore<RightbarState>()((set) => ({
    isOpen: false,
    open: () => set({ isOpen: true }),
    set: (open) => set({ isOpen: open }),
  }));
}

const RightbarContext = createContext<StoreApi<RightbarState> | null>(null);

/**
 * Keeps whether the Theme drawer is open, for the drawer and for what opens it: it stands
 * around both. The drawer is a checkbox, whose last label is the drawer's own overlay, and
 * this is that checkbox's state.
 */
export function RightbarProvider({ children }: { children?: ReactNode }) {
  const [store] = useState(createRightbarStore);
  return createElement(RightbarContext, { value: store }, children);
}

/** Whether the Theme drawer is open, and the way to open and close it. */
export function useRightbar(): RightbarState {
  const store = useContext(RightbarContext);
  if (store === null)
    throw new Error("useRightbar() needs a RightbarProvider.");
  return useStore(store);
}
