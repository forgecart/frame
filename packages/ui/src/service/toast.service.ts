"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { createStore, useStore, type StoreApi } from "zustand";

import { randomUuid } from "../util/secure-context.util.ts";

export interface Toast {
  id: string;
  type: "success" | "error" | "info" | "warning";
  message: string;
  /** How long it stays, in milliseconds. */
  duration: number;
}

interface ToastState {
  /** What is shown now, the oldest first. */
  toasts: readonly Toast[];
  success(message: string, duration?: number): void;
  error(message: string, duration?: number): void;
  info(message: string, duration?: number): void;
  warning(message: string, duration?: number): void;
  dismiss(id: string): void;
}

export function createToastStore(
  toasts: readonly Toast[] = [],
): StoreApi<ToastState> {
  return createStore<ToastState>()((set) => {
    function show(toast: Omit<Toast, "id">): void {
      set((state) => ({
        toasts: [...state.toasts, { ...toast, id: randomUuid() }],
      }));
    }
    return {
      toasts,
      success: (message, duration = 3000) =>
        show({ type: "success", message, duration }),
      error: (message, duration = 5000) =>
        show({ type: "error", message, duration }),
      info: (message, duration = 3000) =>
        show({ type: "info", message, duration }),
      warning: (message, duration = 4000) =>
        show({ type: "warning", message, duration }),
      dismiss: (id) =>
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
    };
  });
}

const ToastContext = createContext<StoreApi<ToastState> | null>(null);

function useToastStore(): StoreApi<ToastState> {
  const store = useContext(ToastContext);
  if (store === null) throw new Error("A message needs a ToastProvider.");
  return store;
}

/** Keeps the messages of an open page. They are made for this page alone: one server draws the pages of many people. */
export function ToastProvider({
  toasts,
  children,
}: {
  /** The messages the page begins with. */
  toasts?: readonly Toast[];
  children?: ReactNode;
}) {
  const [store] = useState(() => createToastStore(toasts));
  return createElement(ToastContext, { value: store }, children);
}

/** The way to show a message: `toast.success("Product saved")`. */
export function useToast(): Pick<
  ToastState,
  "success" | "error" | "info" | "warning"
> {
  return useToastStore().getState();
}

/** The messages that are shown now, for the one place that draws them. */
export function useToasts(): Pick<ToastState, "toasts" | "dismiss"> {
  return useStore(useToastStore());
}
