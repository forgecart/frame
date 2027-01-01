/** What a new shop does first, in the order in which a page lists it. */
export const FIRST_STEPS = ["storefront", "domain", "publish"] as const;

/** Change the storefront, connect a domain, or publish. */
export type FirstStep = (typeof FIRST_STEPS)[number];

export interface FirstSteps {
  /** Whether the open shop has done `step`. A call that fails throws a `DataFault`. */
  isDone(step: FirstStep, signal: AbortSignal): Promise<boolean>;
}
