import type { DeploymentPhase } from "./deployment.types.ts";

/** What is known of where a shop's website stands. */
export interface WebsiteAddresses {
  readonly phase: DeploymentPhase;
  /** The address of the published website, the last known one. */
  readonly published: string | null;
  /** The address of the preview, which every shop has. */
  readonly preview: string | null;
}

/** Where a shop's website is seen. */
export interface WebsitePlace {
  /** The published website, else the preview; `null` until either is known. */
  readonly address: string | null;
  /** It is the published one. */
  readonly published: boolean;
}
