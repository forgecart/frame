import { createElement, type ComponentProps } from "react";

import { useToast } from "../../service/toast.service.ts";
import type { PartState } from "../../sheet/part-state.ts";
import { EmptyState } from "./empty-state.tsx";

/** Its two buttons say with a message that they were pressed. */
function Pressed(props: ComponentProps<typeof EmptyState>) {
  const toast = useToast();
  return createElement(EmptyState, {
    onAction: () => toast.success("The first button was pressed"),
    onSecondaryAction: () => toast.info("The second button was pressed"),
    ...props,
  });
}

const stateOf = (
  name: string,
  props: ComponentProps<typeof EmptyState>,
): PartState => ({ name, draw: () => createElement(Pressed, props) });

export const states: PartState[] = [
  stateOf("page", {
    icon: "lucide--package",
    title: "No products yet",
    description: "Add the first one, and it shows up here.",
    actionLabel: "Add product",
    actionIcon: "lucide--plus",
  }),
  stateOf("card", { variant: "card", title: "No orders yet" }),
  stateOf("dashed", {
    variant: "dashed",
    icon: "lucide--image",
    title: "No pictures yet",
    description: "Drop one here.",
  }),
  stateOf("inline", { variant: "inline", title: "No notes yet" }),
  stateOf("filtered", {
    filtered: true,
    title: "No products match this search",
    actionLabel: "Clear search",
  }),
  stateOf("two-buttons", {
    variant: "card",
    icon: "lucide--package",
    title: "No products yet",
    actionLabel: "Add product",
    actionIcon: "lucide--plus",
    secondaryLabel: "Import instead",
  }),
];
