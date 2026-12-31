import { createElement, type ComponentProps } from "react";

import { useToast } from "../../service/toast.service.ts";
import type { PartState } from "../../sheet/part-state.ts";
import { ErrorState } from "./error-state.tsx";

/** Its button says with a message that it was pressed. */
function Pressed(props: ComponentProps<typeof ErrorState>) {
  const toast = useToast();
  return createElement(ErrorState, {
    onRetry: () => toast.info("The button was pressed"),
    ...props,
  });
}

const stateOf = (
  name: string,
  props: ComponentProps<typeof ErrorState>,
): PartState => ({ name, draw: () => createElement(Pressed, props) });

export const states: PartState[] = [
  stateOf("banner", {
    title: "The products did not load",
    description: "Check your connection, then try again.",
  }),
  stateOf("banner-warning", {
    tone: "warning",
    title: "The prices are hidden for your role",
    description: "They need the right to read prices.",
    retryLabel: null,
  }),
  stateOf("card", {
    variant: "card",
    title: "Couldn't load this order",
    description: "Check your connection, then try again.",
  }),
  stateOf("inline", {
    variant: "inline",
    title: "Couldn't load the notes",
  }),
  stateOf("floating", {
    variant: "floating",
    tone: "warning",
    title: "The page is not up to date",
    description: "The last change did not arrive.",
    retryLabel: "Load it again",
  }),
  stateOf("busy", {
    variant: "card",
    title: "Couldn't load this order",
    description: "Check your connection, then try again.",
    busy: true,
  }),
];
