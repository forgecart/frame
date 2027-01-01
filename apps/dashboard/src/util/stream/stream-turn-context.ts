"use client";

import { createContext, useContext, type RefObject } from "react";

import type { StreamTurnContext } from "../../type/stream/stream.types.ts";
import type {
  Params,
  QueryParams,
} from "../../type/stream/turn-route.types.ts";

/** What a turn's page reads about its own turn, and what it does to it. */
export interface Turn extends StreamTurnContext {
  /** The turn's own address — path, query and fragment. */
  readonly url: string;
  /** The parts of the address that change, by the names in the page file. */
  readonly params: Params;
  readonly query: QueryParams;
  /** What stands behind `#`; `null` without one. */
  readonly fragment: string | null;
  /**
   * Goes to `url`, which may be written from the turn's own address: `go("?page=2")`.
   * Another query of the page changes this turn, and another page opens a turn of
   * its own. With `replace` the page gives its place to the other one.
   * `false` when nothing came of it, because a page that was asked stays.
   */
  go(url: string, how?: { readonly replace?: boolean }): Promise<boolean>;
  /** Something is typed into the page that is not stored: it stays drawn wherever the column goes. */
  touched(): void;
}

export const TurnContext = createContext<Turn | null>(null);

/**
 * A PAGE'S OWN TURN. Several pages stand in the column at a time, so none of
 * them may ask the browser for its address: it asks its turn. `null` outside of
 * the column, where the page is the only one on the screen.
 */
export function useTurn(): Turn | null {
  return useContext(TurnContext);
}

/** What a turn's frame says of its turn as it opens the turn's scope. */
export interface TurnSeat {
  /** Empty while the list of the opened pages has not begun: at the first drawing. */
  readonly id: string;
  /** The turn is the one most in view. */
  readonly inView: boolean;
  /** The turn stands within one column-height of the view. */
  readonly near: boolean;
  /** The turn is the one whose URL the browser shows. */
  readonly isAddress: boolean;
  /** The turn's compact title pill stands over its page. */
  readonly titlePinned: boolean;
  /** The turn's own box. */
  readonly box: RefObject<HTMLElement | null>;
}
