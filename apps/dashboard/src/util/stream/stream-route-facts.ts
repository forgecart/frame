import type { StreamPageFacts } from "../../type/stream/stream.types.ts";
import type { TurnRecognition } from "../../type/stream/turn-route.types.ts";

import { urlPath } from "./stream-url.ts";

/** An address that names no page — nothing to draw. */
const NO_PAGE: StreamPageFacts = {
  hasPage: false,
  frame: "turn",
  family: null,
  host: null,
};

/**
 * WHAT A RECOGNISED ADDRESS SAYS ABOUT ITS PAGE. Its store family is its own or,
 * without one, that of the page it stands in — so an outer page (Settings) names
 * the family of every page below it. All pages below one outer page have the
 * same host: the path of that page.
 */
export function pageFactsOf(
  recognised: TurnRecognition | null,
): StreamPageFacts {
  if (recognised === null) return NO_PAGE;
  const { url, page, host } = recognised;
  return {
    hasPage: true,
    frame: "turn",
    family: page.family ?? host?.family ?? null,
    host: host === null ? null : pathOf(url, partsOf(host.address).length),
  };
}

/** The first `count` parts of the path of `url`, as they stand there. */
function pathOf(url: string, count: number): string {
  return `/${partsOf(urlPath(url)).slice(0, count).join("/")}`;
}

/** What stands between the strokes of a path; an empty part counts for nothing. */
function partsOf(path: string): string[] {
  return path.split("/").filter((part) => part.length > 0);
}
