import type { StreamEntry } from "../../type/stream/stream.types.ts";

/**
 * THE LINES OF THE FEED. A hairline stands between two neighbouring entries
 * exactly when one of them is a page turn, and between two chat lines never —
 * what was said and what was answered are one exchange. Two lines carry that
 * rule, both a page turn's own: its TRAILING line, after its page, whenever
 * another entry follows it (so none after the last entry), and its LEAD line,
 * before its page, whenever anything but a page turn stands before it — a page
 * turn there already ends with its own trailing line.
 *
 * This returns the page turns that draw a lead line, by id.
 */
export function leadLines(
  entries: readonly Pick<StreamEntry, "kind" | "id">[],
): ReadonlySet<string> {
  const leads = new Set<string>();
  let before: StreamEntry["kind"] | null = null;
  for (const entry of entries) {
    if (entry.kind === "page" && before !== null && before !== "page")
      leads.add(entry.id);
    before = entry.kind;
  }
  return leads;
}
