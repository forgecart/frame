"use client";

import { useEffect } from "react";

import { NAME } from "@frame/ui/name.ts";

/** Between two names of a title. */
const NAME_JOIN = " · ";

/**
 * The names, the product's behind them. A page headed "Welcome to ForgeCart" has said it by
 * itself.
 */
export function titleOf(names: readonly string[]): string {
  const page = names.join(NAME_JOIN);
  if (page === "") return NAME;
  return page.endsWith(NAME) ? page : `${page}${NAME_JOIN}${NAME}`;
}

/**
 * THE TITLE OF THE BROWSER'S TAB — the open page, then the product: "Orders · ForgeCart".
 *
 * The one place that sets it: no page has a title of its own to give. While the shell stands it
 * says which page is open, by the `names` the shell has for it. While nothing names the page the
 * product stands alone, so the name of a page that has gone never stays.
 */
export function useBrowserTitle(names: readonly string[]): void {
  const text = titleOf(names);
  useEffect(() => {
    document.title = text;
    return () => {
      document.title = NAME;
    };
  }, [text]);
}
