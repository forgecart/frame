import { goToSite, type PublishState } from "@frame/data/publish/publish.ts";

import type {
  DeploymentPhase,
  PublishOutcome,
} from "../type/deployment.types.ts";

/** How far a publish is, in the words of the button. The time in which the project is saved counts as `building`. */
export function phaseOf(state: PublishState | null): DeploymentPhase {
  switch (state?.step) {
    case "preparing":
    case "waiting":
    case "building":
      return "building";
    case "starting":
      return "staging";
    case "failed":
      return "failed";
    default:
      return state?.address !== undefined || state?.publishedAt !== undefined
        ? "running"
        : "idle";
  }
}

/** A publish is on its way. What comes before it, the preparation, does not count. */
export function publishRuns(state: PublishState | null): boolean {
  return (
    state?.step === "waiting" ||
    state?.step === "building" ||
    state?.step === "starting"
  );
}

/**
 * How a publish ended between two states, one after the other; null when none did.
 * The end of a preparation counts only for the window that `pressed`: in any other
 * the state can go back to a failure that was told already.
 */
export function outcomeOf(
  before: PublishState | null,
  now: PublishState | null,
  pressed: boolean,
): PublishOutcome | null {
  if (!publishRuns(before) && !(pressed && before?.step === "preparing"))
    return null;
  switch (phaseOf(now)) {
    case "running":
      return { result: "published", url: goToSite(now), errorMessage: null };
    case "failed":
      return {
        result: "failed",
        url: null,
        errorMessage: now?.failure?.text || null,
      };
    default:
      return null;
  }
}
