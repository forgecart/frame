import type {
  StreamPageTurn,
  StreamState,
  TurnLiveness,
} from "../../type/stream/stream.types.ts";

import { pageTurns } from "./stream-turns.ts";

/**
 * THE LIVE WINDOW — which page turns draw their page, and which stand as a
 * shimmer of their last height. Pure; the store and the frames decide WHEN.
 *
 * A page turn is live when it is the centre turn — the one the column last
 * settled on, else the router's — or one of the {@link LIVE_RADIUS} page turns
 * before or after it, AND no nearer turn of the window shares its store
 * family. Two pages of one family read and write the same root store ("the
 * current order", one list's page number): alive together they would paint
 * each other's rows, so only one of a family is drawn.
 *
 * A KEPT turn is drawn whatever the window says: a turn holding unsaved input
 * (`held`), and a turn whose page the merchant typed into (`touched`). It also
 * holds its family's one place against every nearer turn, so neither the
 * reader's scroll nor a page he opens next destroys what he typed — the other
 * page of that family waits as a shimmer that says which page it waits for.
 *
 * A frame keeps the page it drew for as long as its turn stays live, whatever
 * the router does meanwhile; a turn that leaves the window and returns is
 * drawn fresh from its URL.
 */

/** Page turns either side of the centre that stay live. */
export const LIVE_RADIUS = 5;

/** What the window is read from. */
type WindowState = Pick<
  StreamState,
  "turns" | "view" | "mounted" | "held" | "touched"
>;

/** The page turn the window is centred on: the turn in view, else the router's, else none. */
export function windowCentre(
  state: Pick<WindowState, "turns" | "view" | "mounted">,
): string | null {
  const ids = pageTurns(state.turns).map((turn) => turn.id);
  if (state.view !== null && ids.includes(state.view)) return state.view;
  if (state.mounted !== null && ids.includes(state.mounted))
    return state.mounted;
  return null;
}

/** How every page turn is drawn now, by its id. */
export function turnLiveness(
  state: WindowState,
): ReadonlyMap<string, TurnLiveness> {
  const pages = pageTurns(state.turns);
  const centre = windowCentre(state);
  const at = pages.findIndex((turn) => turn.id === centre);
  const near =
    at < 0
      ? []
      : pages.slice(Math.max(0, at - LIVE_RADIUS), at + LIVE_RADIUS + 1);
  const taken = new Set(familyHolders(state).keys());
  const live = new Set([
    ...nearestOfEachFamily(near, centre, taken),
    ...state.held,
    ...state.touched,
  ]);
  return new Map(
    pages.map((turn): [string, TurnLiveness] => [
      turn.id,
      live.has(turn.id) ? "live" : "unmounted",
    ]),
  );
}

/**
 * The kept turn of each store family, by the family's name — the page every
 * other turn of that family waits for. The newest, should two stand.
 */
export function familyHolders(
  state: Pick<WindowState, "turns" | "held" | "touched">,
): ReadonlyMap<string, StreamPageTurn> {
  const kept = [...state.held, ...state.touched];
  const holders = new Map<string, StreamPageTurn>();
  for (const turn of pageTurns(state.turns)) {
    if (turn.family !== null && kept.includes(turn.id))
      holders.set(turn.family, turn);
  }
  return holders;
}

/**
 * Of the window's turns, the ones that may be drawn: every turn with no
 * family, and of each family no kept turn holds (`taken`) the turn nearest
 * the centre — the newer of two equally near.
 */
function nearestOfEachFamily(
  near: readonly StreamPageTurn[],
  centre: string | null,
  taken: ReadonlySet<string>,
): readonly string[] {
  const at = near.findIndex((turn) => turn.id === centre);
  const nearest = new Map<string, { id: string; distance: number }>();
  const free: string[] = [];
  near.forEach((turn, index) => {
    if (turn.family === null) {
      free.push(turn.id);
      return;
    }
    if (taken.has(turn.family)) return;
    const distance = Math.abs(index - at);
    const best = nearest.get(turn.family);
    if (best === undefined || distance <= best.distance) {
      nearest.set(turn.family, { id: turn.id, distance });
    }
  });
  return [...free, ...Array.from(nearest.values(), (best) => best.id)];
}
