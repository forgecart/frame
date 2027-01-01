import {
  createElement,
  Fragment,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import { useToast } from "@frame/ui/service/toast.service.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { DlWidgetCard } from "./dl-widget-card.tsx";

type Card = ComponentProps<typeof DlWidgetCard>;

/** Each card is given the content, whether its face shows it or not. */
const cups: Card = {
  title: "Blue cups",
  subtitle: "What stands on the shelf",
  testId: "sheet-card",
  children: createElement(
    Fragment,
    null,
    createElement("p", null, "Twelve cups are ready."),
    createElement("p", null, "Three more are in the oven."),
  ),
};

const loaded: Card = {
  ...cups,
  action: createElement(
    "button",
    { type: "button", className: "btn btn-sm" },
    "Add a cup",
  ),
};

const failed: Card = {
  ...cups,
  face: "error",
  error: {
    title: "Couldn't load the cups",
    description: "Check your connection, then try again.",
    retryLabel: "Try again",
  },
};

/** Its button says with a message that it was pressed. */
function Empty() {
  const toast = useToast();
  return createElement(DlWidgetCard, {
    ...cups,
    face: "empty",
    empty: {
      icon: "lucide--package",
      title: "No cups yet",
      description: "Add the first one, and it shows up here.",
      actionLabel: "Add a cup",
      variant: "card",
    },
    onEmptyAction: () => toast.success("The button was pressed"),
  });
}

/** A failed card that counts how often it asks, and is busy until the answer comes. */
function Tried() {
  const [asked, setAsked] = useState(0);
  const [busy, setBusy] = useState(false);
  return createElement(
    "div",
    null,
    createElement(DlWidgetCard, {
      ...failed,
      retryBusy: busy,
      onRetry: () => {
        setAsked((times) => times + 1);
        setBusy(true);
      },
    }),
    createElement("p", null, `Asked ${asked}`),
    createElement(
      "button",
      { type: "button", onClick: () => setBusy(false) },
      "Answer",
    ),
  );
}

const stateOf = (name: string, draw: () => ReactNode): PartState => ({
  name,
  draw,
});

const cardOf = (name: string, props: Card): PartState =>
  stateOf(name, () => createElement(DlWidgetCard, props));

export const states: PartState[] = [
  cardOf("loaded", loaded),
  cardOf("loading", { ...cups, face: "loading" }),
  stateOf("empty", () => createElement(Empty)),
  cardOf("error", failed),
  cardOf("refreshing", { ...loaded, refreshing: true }),
  cardOf("machine", { ...loaded, surface: "machine" }),
  { ...stateOf("tried", () => createElement(Tried)), noPicture: true },
];
