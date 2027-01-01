import type { StreamAnswerLine } from "../../type/stream/stream.types.ts";

/** Before the assistant did anything. */
const FIRST = "Let me check what I can do for you…";
/** It wrote something, and goes on. */
const GOES_ON = "Working on it…";
/** What it changed is checked and put on the site, after its last words. */
const LANDS = "Putting it on your site…";

/**
 * What an errand is at, in one line: the step in flight. Between two steps the last one stands on, so the
 * line does not flicker.
 */
export function errandWords(lines: readonly StreamAnswerLine[]): string {
  const steps = lines.filter((line) => line.kind === "tool");
  const current = steps.filter((step) => step.status === "running").at(-1);
  if (current !== undefined) return `${current.words.running}…`;
  const last = lines.at(-1);
  if (last === undefined) return FIRST;
  if (last.kind === "tool") return `${last.words.running}…`;
  const hasChangedSite = steps.some(
    (step) => step.status === "done" && step.acts === "site",
  );
  return hasChangedSite ? LANDS : GOES_ON;
}
