import type { PartState } from "@frame/ui/sheet/part-state.ts";

/** The states of every part by the name of the part, from the files that were found, by their path. */
export function sheetOf(
  found: Readonly<Record<string, readonly PartState[]>>,
): ReadonlyMap<string, readonly PartState[]> {
  const sheet = new Map<string, readonly PartState[]>();
  for (const [path, states] of Object.entries(found)) {
    const part = path.slice(path.lastIndexOf("/") + 1, -".states.ts".length);
    const names = new Set(states.map(({ name }) => name));
    if (names.size < states.length)
      throw new Error(`Two states of the part ${part} have one name: ${path}.`);
    if (sheet.has(part))
      throw new Error(`Two parts have the name ${part}: ${path} is one.`);
    sheet.set(part, states);
  }
  return new Map([...sheet].sort(([a], [b]) => a.localeCompare(b, "en")));
}
