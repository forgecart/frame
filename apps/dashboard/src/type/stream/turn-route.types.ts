import type { PageComponent, PageFile } from "../../page/page-file.ts";

/** The parts of an address that change, by the names the page file gives them. */
export type Params = Readonly<Record<string, string>>;

/** The query of an address; a word that stands in it several times has all its values. */
export type QueryParams = Readonly<Record<string, string | readonly string[]>>;

/** An address recognised: the page it means, and what it says besides. */
export interface TurnRecognition {
  /** The address as it was asked for; where its page `opens` another one, the address of that one with the same query and fragment. */
  readonly url: string;
  readonly page: PageFile;
  /** The parts of the address that change, decoded. */
  readonly params: Params;
  readonly query: QueryParams;
  /** What stands behind `#`, decoded; `null` without one. */
  readonly fragment: string | null;
  /** The page that this one stands in; `null` for a page that stands in no other. */
  readonly host: PageFile | null;
}

/** A page that was DRAWN: what its address says, and the components that draw it. */
export interface DrawnTurnPage {
  /** Another query makes another one of it; the components stay. */
  readonly recognised: TurnRecognition;
  /** Draws the page, and for a pane the page that it stands in. */
  readonly component: PageComponent;
  /** Draws the pane, as the child of `component`; `null` for a page that stands in no other. */
  readonly pane: PageComponent | null;
}

/** WHERE A DRAWER DRAWS: what the caller does around a draw. */
export interface TurnDrawTarget {
  /** Destroy whatever is drawn. */
  clear(): void;
  /** A page was drawn, and is the caller's from here on. */
  drawn(page: DrawnTurnPage): void;
  /** The drawn page took another URL — a re-bind, or a pane re-seated under it. */
  moved(page: DrawnTurnPage): void;
  /** The URL's page could not be drawn — a page that failed to load, a page a turn cannot draw. */
  failed(error: unknown): void;
}

/** What a drawer holds of the page it drew, or is drawing. */
export interface TurnDrawing {
  /** The URL the container is to show now — it moves when the turn is re-bound. */
  url: string;
  /** The URL the drawn page stands on — behind `url` while a move is being made. */
  seated: string;
  /** A pane's code is loading for a move: a newer URL waits for it, and is caught up then. */
  moving: boolean;
  /** The turn's `draw` count the page was drawn at. */
  readonly draw: number;
  /** The drawn page; `null` while its URL is being recognised, and when it names no page. */
  page: DrawnTurnPage | null;
}
