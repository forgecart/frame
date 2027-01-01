import type {
  StreamNavigation,
  StreamPageFacts,
  StreamPageTurn,
  StreamState,
  StreamVerdict,
} from "../../type/stream/stream.types.ts";

import { isPaneOf, pageTurn, pageTurns } from "./stream-turns.ts";
import { urlPath } from "./stream-url.ts";

/**
 * WHAT A NAVIGATION DOES TO THE CONVERSATION — read off the navigation and the
 * stream as it stands, first match wins:
 *
 * 1. a page REPLACING its own entry (a create page handing over to its
 *    record, a bounce, a query strip) stays the turn it is;
 * 2. a page an assistant's answer opened is always a new turn, even onto the
 *    page already open;
 * 3. Back or Forward onto an entry stamped with a turn goes to that turn —
 *    and is that turn's own query history when it is the one mounted;
 * 4. the page already mounted, opened again, is the same turn (its query and
 *    fragment re-bound) — and so is another pane of the host it draws
 *    (Settings stays one turn, its pane swapped);
 * 5. the newest turn's page, opened from an older turn, is walked down to;
 * 6. anything else is a new turn at the foot.
 *
 * The landed route overrides it ({@link landingVerdict}): a URL that
 * names no page appends nothing.
 */
export function classifyNavigation(
  state: StreamState,
  navigation: StreamNavigation,
): StreamVerdict {
  const path = urlPath(navigation.url);
  const mounted = pageTurn(state.turns, state.mounted);
  const own = navigation.trigger === "imperative";
  if (own && navigation.replaceUrl && mounted !== null) {
    return { kind: "in-place" };
  }
  if (own && navigation.answer) return { kind: "append" };
  const restored =
    navigation.trigger === "popstate"
      ? pageTurn(state.turns, navigation.restoredTurn)
      : null;
  if (restored !== null && restored.id !== state.mounted) {
    return { kind: "walk", turnId: restored.id };
  }
  if (restored !== null) return { kind: "in-place" };
  if (mounted !== null && drawsPath(mounted, path)) return { kind: "in-place" };
  const newest = pageTurns(state.turns).at(-1);
  if (newest !== undefined && drawsPath(newest, path)) {
    return { kind: "walk", turnId: newest.id };
  }
  return { kind: "append" };
}

/** `path` is the turn's own page, or a pane of the host it draws. */
function drawsPath(turn: StreamPageTurn, path: string): boolean {
  return urlPath(turn.url) === path || isPaneOf(path, turn.host);
}

/** The verdict once the route has landed: what the page itself says wins. */
export function landingVerdict(
  verdict: StreamVerdict,
  facts: StreamPageFacts,
): StreamVerdict {
  if (!facts.hasPage) return { kind: "none" };
  return verdict;
}
