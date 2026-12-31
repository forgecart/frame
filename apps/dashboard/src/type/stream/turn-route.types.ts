import type { ComponentType } from "react";

import type { PageFile } from "../../page/page-file.ts";

/** The parts of an address that change, by the names the page file gives them. */
export type Params = Readonly<Record<string, string>>;

/** The query of an address; a word that stands in it several times has all its values. */
export type QueryParams = Readonly<Record<string, string | readonly string[]>>;

/**
 * ONE level of a URL recognised against the page files: a page, or the page
 * that hosts it.
 *
 * A turn recognises its URL without navigating, so nothing of the router is
 * involved: these are the facts the recognition read off the page files and the
 * URL.
 */
export interface TurnLevel {
  /** The page file that matched this level; `null` only on the root. */
  readonly route: PageFile | null;
  /** The URL segments this level consumed. */
  readonly url: readonly string[];
  /** The parts of the address that change, with those of the level above. */
  readonly params: Params;
  /** The page file's title, inherited under the same rule as `params`. */
  readonly title: string | undefined;
  /** What this level draws, once it is loaded; `null` for the root. */
  readonly component: ComponentType | null;
}

/** A URL recognised: every level from the root to the leaf, and what they all share. */
export interface TurnRecognition {
  /** The URL as the caller named it — every refusal quotes it. */
  readonly url: string;
  /** Root first; the leaf is the page the URL ends on. */
  readonly levels: readonly TurnLevel[];
  readonly queryParams: QueryParams;
  readonly fragment: string | null;
}

/**
 * The PAGE of a recognised turn — the level the frame itself draws — with the
 * levels under it, which the page draws.
 */
export interface TurnPage {
  /** Where the page's level stands among the turn's levels. */
  readonly at: number;
  /** The page's level: the first one under the dashboard's frame that draws something. */
  readonly route: TurnLevel;
  readonly component: ComponentType;
  /** Every level below the page, root-most first — the page of a frame among them. */
  readonly below: readonly TurnLevel[];
}

/**
 * A page that was DRAWN: its component, and the turn's levels, which are
 * re-bound when the turn's URL moves to another query or fragment of the same
 * path, and re-seated when it moves to another pane of the page that hosts it.
 */
export interface DrawnTurnPage {
  readonly component: ComponentType;
  /** Every level of the turn, root first — replaced by a re-seat. */
  routes: readonly TurnLevel[];
  /** Where the page's own level stands in `routes`. */
  readonly pageAt: number;
}

/** WHERE A DRAWER DRAWS: the caller's container, and what the caller does around a draw. */
export interface TurnDrawTarget {
  /** The container the next page is drawn into — asked once per draw, right after `clear`. */
  container(): HTMLElement;
  /** Destroy whatever is drawn. */
  clear(): void;
  /** A page was drawn, and is the caller's from here on. */
  drawn(page: DrawnTurnPage): void;
  /** The drawn page's levels took another URL — a re-bind, or a pane re-seated under it. */
  moved(): void;
  /** The URL's page could not be drawn — a page that failed to load, a page a turn cannot draw. */
  failed(error: unknown): void;
}

/** What a drawer holds of the page it drew, or is drawing. */
export interface TurnDrawing {
  /** The URL the container is to show now — it moves when the turn is re-bound. */
  url: string;
  /** The URL the drawn page's levels stand on — behind `url` while a move is being made. */
  seated: string;
  /** A pane's code is loading for a move: a newer URL waits for it, and is caught up then. */
  moving: boolean;
  /** The turn's `draw` count the page was drawn at. */
  readonly draw: number;
  /** The drawn page; `null` while its URL is being recognised, and when it names no page. */
  page: DrawnTurnPage | null;
}
