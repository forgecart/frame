import { createElement, Fragment } from "react";

import { FIRST_STEPS } from "@frame/data/first-steps/first-steps.ts";
import { useFirstSteps } from "@frame/data/first-steps/use-first-steps.ts";
import {
  PersonProvider,
  useSessionCheck,
} from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

function button(label: string, onClick: () => void) {
  return createElement(
    "button",
    { type: "button", className: "btn btn-ghost btn-sm", onClick },
    label,
  );
}

/** The steps that are done, in one line. */
function lineOf(steps: ReturnType<typeof useFirstSteps>): string {
  if (steps === null) return "off";
  if (!steps.answered) return "waiting";
  return FIRST_STEPS.filter((step) => steps.done[step]).join(", ") || "none";
}

/** Which first steps are done, the check that loads the shop, and the ways to ask and to put the guide away. */
function Tried() {
  const steps = useFirstSteps();
  const { check } = useSessionCheck();
  return createElement(
    Fragment,
    null,
    createElement("p", { "data-testid": "first-steps" }, lineOf(steps)),
    button("Check", () => void check()),
    button("Ask", () => steps?.ask()),
    button("Put away", () => steps?.dismiss()),
  );
}

export const states: PartState[] = [
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(PersonProvider, null, createElement(Tried)),
  },
];
