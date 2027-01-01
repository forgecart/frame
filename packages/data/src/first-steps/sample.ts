import { DataFault } from "../fault.ts";
import { sampleAnswers } from "../person/sample.ts";
import type { SampleState } from "../sample-data.ts";
import type { FirstStep, FirstSteps } from "./first-steps.ts";

/** The states of the sample data that show how far a new shop is. All else in them is as in `signed-in`. */
export const FIRST_STEPS_STATES = [
  "first-steps-none",
  "first-steps-one",
  "first-steps-two",
  "first-steps-all",
  /** The first question on the domain fails; from the second on it is done. */
  "first-steps-no-answer",
  /** The question on the domain never ends. */
  "first-steps-silent",
] as const;

/** The steps that are done, where there are any. */
const DONE: Partial<Record<SampleState, readonly FirstStep[]>> = {
  "first-steps-one": ["storefront"],
  "first-steps-two": ["storefront", "domain"],
  "first-steps-all": ["storefront", "domain", "publish"],
  "first-steps-no-answer": ["storefront", "domain"],
  "first-steps-silent": ["storefront"],
};

/** Made-up answers on the first steps of a shop that is as far as `state` says. */
export function sampleFirstSteps(state: SampleState): FirstSteps {
  const { reachSignedIn } = sampleAnswers(state);
  const done = DONE[state] ?? [];
  /** How many times these answers were asked for the domain so far. */
  let domainAsked = 0;

  return {
    async isDone(step) {
      if (step === "domain") domainAsked += 1;
      const first = domainAsked === 1;
      await reachSignedIn();
      if (step === "domain") {
        if (state === "first-steps-silent") await new Promise<never>(() => {});
        if (state === "first-steps-no-answer" && first)
          throw new DataFault({ code: "unavailable", kind: "no-answer" });
      }
      return done.includes(step);
    },
  };
}
