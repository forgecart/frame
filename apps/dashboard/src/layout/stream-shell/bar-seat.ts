"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
  type RefCallback,
} from "react";

const BarSeatContext = createContext<HTMLElement | null>(null);
const BarSeatRefContext = createContext<RefCallback<HTMLElement> | undefined>(
  undefined,
);

/** Keeps the middle cell of the command bar: the lines of the conversation stand over it, as wide as it is. */
export function BarSeatProvider({ children }: { children?: ReactNode }) {
  const [seat, setSeat] = useState<HTMLElement | null>(null);
  return createElement(
    BarSeatRefContext,
    { value: setSeat },
    createElement(BarSeatContext, { value: seat }, children),
  );
}

/** The `ref` of the bar's middle cell. Without a `BarSeatProvider` around the bar there is none. */
export function useBarSeatRef(): RefCallback<HTMLElement> | undefined {
  return useContext(BarSeatRefContext);
}

/** The bar's middle cell; `null` while no bar is drawn. */
export function useBarSeat(): HTMLElement | null {
  return useContext(BarSeatContext);
}
