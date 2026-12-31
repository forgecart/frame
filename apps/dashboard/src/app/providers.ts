"use client";

import { createElement, type ComponentType, type ReactNode } from "react";

import { ThemeProvider } from "@frame/ui/service/theme.service.ts";
import { ToastProvider } from "@frame/ui/service/toast.service.ts";

/** What lives as long as a page is open, the outermost first: one line for each store. */
const PROVIDERS: readonly ComponentType<{ children: ReactNode }>[] = [
  ThemeProvider,
  ToastProvider,
];

/** Hands down to every page what lives as long as it is open. */
export function Providers({ children }: { children: ReactNode }): ReactNode {
  return PROVIDERS.reduceRight<ReactNode>(
    (inside, Provider) => createElement(Provider, null, inside),
    children,
  );
}
