import type {
  StreamPageFacts,
  StreamPageTurn,
  StreamState,
  StreamTurn,
  TurnReading,
} from "../../type/stream/stream.types.ts";

import { urlPath } from "./stream-url.ts";

/**
 * THE STREAM'S REDUCERS — every change to the conversation's turns as a pure
 * function of the state before it, so the services only decide WHEN and these
 * decide WHAT.
 */

/** How many turns a stream keeps; beyond it the oldest records are dropped. */
export const MAX_STREAM_TURNS = 200;

/** What a landed route says of the turn that draws it — its store family and its pane host. */
export type TurnFacts = Pick<StreamPageFacts, "family" | "host">;

/** No stream running — nothing armed, nothing opened. */
export const EMPTY_STREAM: StreamState = {
  stream: "",
  scope: "",
  minted: 0,
  turns: [],
  mounted: null,
  view: null,
  address: null,
  held: [],
  touched: [],
};

/** Is this turn a page — the kind with a frame, a separator and a mount? */
export function isPageTurn(turn: StreamTurn): turn is StreamPageTurn {
  return turn.kind === "page";
}

/** The page turns, oldest first. */
export function pageTurns(
  turns: readonly StreamTurn[],
): readonly StreamPageTurn[] {
  return turns.filter(isPageTurn);
}

/** The page turn with this id, or `null`. */
export function pageTurn(
  turns: readonly StreamTurn[],
  id: string | null,
): StreamPageTurn | null {
  if (id === null) return null;
  return pageTurns(turns).find((turn) => turn.id === id) ?? null;
}

/** `path` is the pane host's own, or a pane under it. */
export function isPaneOf(path: string, host: string | null): boolean {
  return host !== null && (path === host || path.startsWith(`${host}/`));
}

/** A stream that begins on the page the merchant landed on — its one turn. */
export function freshOn(
  stream: string,
  scope: string,
  url: string,
  facts: TurnFacts,
): StreamState {
  const first = pageAt(`${stream}.1`, url, facts);
  return {
    ...EMPTY_STREAM,
    stream,
    scope,
    minted: 1,
    turns: [first],
    mounted: first.id,
    view: first.id,
    address: first.id,
  };
}

/** A stream that begins with no turn: on a URL that names no page. */
export function freshBare(stream: string, scope: string): StreamState {
  return { ...EMPTY_STREAM, stream, scope };
}

/** A new page at the foot, the router's and in view — the turn it left stays where it is. */
export function appendPage(
  state: StreamState,
  url: string,
  facts: TurnFacts,
): StreamState {
  const minted = state.minted + 1;
  const page = pageAt(`${state.stream}.${String(minted)}`, url, facts);
  const keep = [page.id, state.address, ...state.held, ...state.touched];
  return {
    ...state,
    minted,
    turns: bounded([...state.turns, page], keep),
    mounted: page.id,
    view: page.id,
  };
}

/** Back, Forward or a link to the newest page: the router takes that turn, the column is centred on it. */
export function walkTo(state: StreamState, turnId: string): StreamState {
  return { ...state, mounted: turnId, view: turnId };
}

/** The column settled with this page turn most in view — the live window's new centre. */
export function centreOn(state: StreamState, turnId: string): StreamState {
  if (state.view === turnId || pageTurn(state.turns, turnId) === null)
    return state;
  return { ...state, view: turnId };
}

/** The browser shows a URL no turn draws (one that names no page): no turn is the address. */
export function leaveAddress(state: StreamState): StreamState {
  return state.address === null ? state : { ...state, address: null };
}

/** The navigation that landed wrote the browser's entry: the router's turn is the address now. */
export function markAddress(state: StreamState): StreamState {
  return state.address === state.mounted
    ? state
    : { ...state, address: state.mounted };
}

/**
 * A turn takes `url` where it stands — no new turn. Its page is KEPT when only
 * its query or its fragment moved (re-bound) or when the URL is another pane of
 * the host it already draws (re-seated), and drawn afresh (`draw + 1`) when the
 * URL names another page: the old page's heading goes with that page, and the new
 * one has drawn none yet.
 */
export function retargetTurn(
  state: StreamState,
  turnId: string | null,
  url: string,
  facts: TurnFacts,
): StreamState {
  return mapPage(state, turnId, (turn) => {
    if (
      turn.url === url &&
      turn.family === facts.family &&
      turn.host === facts.host
    )
      return turn;
    const samePath = urlPath(turn.url) === urlPath(url);
    const sameHost = turn.host !== null && turn.host === facts.host;
    const moved = { ...turn, url, family: facts.family, host: facts.host };
    if (samePath || sameHost) return moved;
    return { ...moved, draw: turn.draw + 1, title: null, trail: null };
  });
}

/**
 * `url` is another PANE of the host this turn draws (Settings, pane to pane):
 * the page is kept and its routed part swapped, so the turn changes height
 * under the reader — the column goes back to the turn's line, as it would to a
 * page that had just opened.
 */
export function movesPane(
  state: StreamState,
  turnId: string | null,
  url: string,
): boolean {
  const turn = pageTurn(state.turns, turnId);
  if (turn === null || turn.host === null) return false;
  const path = urlPath(url);
  return urlPath(turn.url) !== path && isPaneOf(path, turn.host);
}

/** The router's turn takes the landed URL where it stands ({@link retargetTurn}). */
export function rebindInPlace(
  state: StreamState,
  url: string,
  facts: TurnFacts,
): StreamState {
  return retargetTurn(state, state.mounted, url, facts);
}

/**
 * A turn's page rewrote its own address without the router — a create form
 * that became its record. The turn is that URL's from now on and its page is
 * KEPT (the draw count stands): nothing is redrawn, and a later remount draws
 * the record instead of an empty create form.
 */
export function adoptUrl(
  state: StreamState,
  turnId: string,
  url: string,
): StreamState {
  return mapPage(state, turnId, (turn) =>
    turn.url === url ? turn : { ...turn, url },
  );
}

/** What a live frame read off its page — written only when something moved. */
export function recordReading(
  state: StreamState,
  turnId: string,
  reading: TurnReading,
): StreamState {
  return mapPage(state, turnId, (turn) =>
    turn.title === reading.title &&
    turn.trail === reading.trail &&
    turn.height === reading.height
      ? turn
      : { ...turn, ...reading },
  );
}

/**
 * A page turn holds unsaved input, or no longer does. A held turn stays live
 * wherever the window is and is never dropped by the bound.
 */
export function holdTurn(
  state: StreamState,
  turnId: string,
  held: boolean,
): StreamState {
  const next = listed(state.held, state.turns, turnId, held);
  return next === state.held ? state : { ...state, held: next };
}

/**
 * The merchant typed into a page turn's drawn page, or that page is gone or
 * stored all of it. A touched turn stays drawn wherever the column stands and
 * is never dropped by the bound: scrolling does not throw input away.
 */
export function touchTurn(
  state: StreamState,
  turnId: string,
  touched: boolean,
): StreamState {
  const next = listed(state.touched, state.turns, turnId, touched);
  return next === state.touched ? state : { ...state, touched: next };
}

/**
 * The router's turn takes its family's one place: a NAVIGATION to a page of a
 * family lets go of every other touched page of it — as leaving a page does in
 * the classic layout — where a scroll never does. A page that holds unsaved
 * input keeps the place: in the classic layout it asks before it is left, and
 * here the page just opened waits for it.
 */
export function yieldFamily(state: StreamState): StreamState {
  const family = pageTurn(state.turns, state.mounted)?.family ?? null;
  if (family === null || state.touched.length === 0) return state;
  const touched = state.touched.filter(
    (id) =>
      id === state.mounted || pageTurn(state.turns, id)?.family !== family,
  );
  return touched.length === state.touched.length
    ? state
    : { ...state, touched };
}

/** The merchant gave up what a page turn keeps: nothing holds its page drawn any more. */
export function letGo(state: StreamState, turnId: string): StreamState {
  return touchTurn(holdTurn(state, turnId, false), turnId, false);
}

function pageAt(id: string, url: string, facts: TurnFacts): StreamPageTurn {
  return {
    kind: "page",
    id,
    url,
    draw: 0,
    title: null,
    trail: null,
    height: null,
    family: facts.family,
    host: facts.host,
  };
}

/** `ids` with `turnId` in it or out of it — the same list back when nothing moves. */
function listed(
  ids: readonly string[],
  turns: readonly StreamTurn[],
  turnId: string,
  on: boolean,
): readonly string[] {
  if (ids.includes(turnId) === on) return ids;
  if (on && pageTurn(turns, turnId) === null) return ids;
  const others = ids.filter((id) => id !== turnId);
  return on ? [...others, turnId] : others;
}

function mapPage(
  state: StreamState,
  turnId: string | null,
  change: (turn: StreamPageTurn) => StreamPageTurn,
): StreamState {
  if (turnId === null) return state;
  const turns = state.turns.map((turn) =>
    isPageTurn(turn) && turn.id === turnId ? change(turn) : turn,
  );
  const same = turns.every((turn, index) => turn === state.turns.at(index));
  return same ? state : { ...state, turns };
}

/** The newest {@link MAX_STREAM_TURNS}, never dropping a turn `keep` names. */
export function bounded(
  turns: readonly StreamTurn[],
  keep: readonly (string | null)[],
): readonly StreamTurn[] {
  const excess = turns.length - MAX_STREAM_TURNS;
  if (excess <= 0) return turns;
  const dropped = new Set(
    turns
      .filter((turn) => !keep.includes(turn.id))
      .slice(0, excess)
      .map((turn) => turn.id),
  );
  return turns.filter((turn) => !dropped.has(turn.id));
}

/**
 * What of the conversation outlives the frame it was drawn in: the pages that
 * were open, and what was said. Whatever was typed into a page went with the
 * frame, and so did a line that has reached no thread of the canvas: the
 * message it would be handed over with again is gone.
 */
export function withoutFrame(state: StreamState): StreamState {
  const turns = state.turns.filter(
    (turn) =>
      turn.kind !== "said" ||
      turn.handoff === null ||
      turn.handoff.thread !== null,
  );
  return { ...state, turns, held: [], touched: [] };
}
