import type {
  StreamEntry,
  StreamTurn,
} from "../../type/stream/stream.types.ts";

/**
 * THE FEED'S ENTRIES — every turn in the order it is read, each with its
 * 1-based place among all of them (what `aria-posinset` names): a page turn's
 * frame, or a chat line.
 */
export function streamEntries(
  turns: readonly StreamTurn[],
): readonly StreamEntry[] {
  return turns.map((turn, index): StreamEntry => {
    const position = index + 1;
    if (turn.kind === "page")
      return { kind: "page", id: turn.id, position, turn };
    return { kind: "bubble", id: turn.id, position, turn };
  });
}
