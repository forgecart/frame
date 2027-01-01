import type { PageFile } from "../page/page-file.ts";
import type { MenuSection } from "../type/sidebar.types.ts";
import type { StreamPageTurn } from "../type/stream/stream.types.ts";
import {
  UNNAMED_TURN,
  navLabelFor,
  navPlaces,
} from "../util/stream/stream-heading.ts";
import { urlPath } from "../util/stream/stream-url.ts";
import { recognise } from "../util/stream/turn-recognizer.ts";

import type { OpenPage } from "./open-page.service.ts";

interface StreamLabels {
  /** What the dashboard calls `url`, or `null` when neither the menu nor a page file names it. */
  labelFor(url: string): string | null;
  /** What a turn is called: its page's own title, else what the dashboard calls its URL. */
  nameOf(turn: StreamPageTurn): string;
  /**
   * The names of the open page, the closest first: its turn's, and before it the
   * open pane's where the page hosts one (Settings). None while nothing names it.
   */
  namesOf(open: OpenPage): readonly string[];
}

/**
 * WHAT THE DASHBOARD CALLS A URL — the name a turn goes by while its page has
 * drawn no heading of its own (and for a page that never draws one): the label
 * of the menu's row that leads to it, else the title of its page file. And so
 * WHAT THE OPEN PAGE IS CALLED. `sections` is the menu of the person who asks.
 */
export function streamLabels(
  pages: readonly PageFile[],
  sections: readonly MenuSection[],
): StreamLabels {
  const places = navPlaces(sections);

  function labelFor(url: string): string | null {
    const page = recognise(url, pages)?.page;
    // The menu would give a page inside another one the name of the page around it.
    if (page?.under !== undefined) return page.menu?.label ?? page.title;
    return navLabelFor(urlPath(url), places) ?? page?.title ?? null;
  }

  return {
    labelFor,
    nameOf: (turn) => turn.title || labelFor(turn.url) || UNNAMED_TURN,
    namesOf({ url, turn }) {
      const title = turn?.title;
      const names =
        title && turn?.host === null ? [title] : [labelFor(url), title];
      return [...new Set(names)].filter((name): name is string =>
        Boolean(name),
      );
    },
  };
}
