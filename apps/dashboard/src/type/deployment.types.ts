/** How far a publish of the site is. */
export type DeploymentPhase =
  "idle" | "building" | "staging" | "restarting" | "running" | "failed";
