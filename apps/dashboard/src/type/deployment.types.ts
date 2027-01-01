/** How far a publish of the site is. */
export type DeploymentPhase =
  "idle" | "building" | "staging" | "restarting" | "running" | "failed";

/** How a publish ended, with what a message about it needs: the address of the live site, or the reason of the failure. */
export interface PublishOutcome {
  readonly result: "published" | "failed";
  readonly url: string | null;
  readonly errorMessage: string | null;
}
