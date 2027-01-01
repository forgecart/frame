import { pageFactsOf } from "../util/stream/stream-route-facts.ts";
import { isPaneOf } from "../util/stream/stream-turns.ts";
import { urlPath } from "../util/stream/stream-url.ts";
import type { StreamTurnOutlet } from "./stream-turn-outlet.service.ts";
import type { StreamStore } from "./stream.service.ts";

/** What becomes of a navigation that a turn's page asked for. */
export type TurnAnswer =
  /** The turn took it where it stands: the browser's entry, another turn's, is left alone. */
  | "taken"
  /** The turn left the conversation: whatever its page still asks for is void. */
  | "void"
  /** It is the router's. */
  | "router";

/**
 * WHO A NAVIGATION BELONGS TO — the rule for one that was asked for in turn
 * `turnId`, by its page or by a press on a link in it.
 *
 * The browser's address stands on ONE turn, the one the last navigation landed
 * on; every other live turn is a page the merchant can still act on. A
 * navigation one of those asks for is its own business whenever it only moves
 * that turn:
 *
 * - another query or fragment of the turn's own path (a tab, a filter, a
 *   page number), or another pane of the page it hosts (Settings): the turn
 *   takes the URL where it stands and its page is kept;
 * - a `replace` by another path (a bounce, a create page handing over to
 *   its record): the turn takes that URL and draws it in its own place.
 *
 * Everything else — a link to another page — is the router's, and opens a new
 * turn at the foot, whoever asked. What the address turn asks for always is.
 */
export function takeInTurn(
  stream: StreamStore,
  { recognise }: Pick<StreamTurnOutlet, "recognise">,
  turnId: string,
  url: string,
  replace: boolean,
): TurnAnswer {
  const turn = stream.pageOf(turnId);
  if (turn === null) return "void";
  if (stream.mounted === turnId) return "router";
  const path = urlPath(url);
  if (urlPath(turn.url) === path || isPaneOf(path, turn.host)) {
    stream.retarget(turnId, url, null);
    return "taken";
  }
  const facts = pageFactsOf(recognise(url));
  if (!replace || !facts.hasPage) return "router";
  stream.retarget(turnId, url, facts);
  return "taken";
}
