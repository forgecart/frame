import { createElement, useState } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { ChatMessageInput } from "../../molecule/chat-message-input/chat-message-input.tsx";
import { barWith } from "../../molecule/chat-message-input/chat-message-input.states.ts";
import type { ChatConfirmation } from "../../type/chat-composer.types.ts";
import type { ErrandTab } from "../../type/errand.types.ts";
import { CommandBarErrand } from "./command-bar-errand.tsx";

const CHANGING: ErrandTab = {
  mark: "working",
  words: "Changing the Home page…",
};
const DONE: ErrandTab = { mark: "done", words: "Done" };
const LARGER: ChatConfirmation = {
  words: "The title of your home page is larger now.",
};

/** What each button of `tried` gives the tab. */
const TABS: Readonly<Record<string, ErrandTab | null>> = {
  Read: { mark: "working", words: "Reading the Home page…" },
  Change: CHANGING,
  Check: { mark: "working", words: "Putting it on your site…" },
  Done: DONE,
  Stopped: { mark: "stopped", words: "Stopped" },
  Nothing: null,
};

interface ShownProps {
  tab: ErrandTab | null;
  onPress?: () => void;
  /** The box has its button that stops. */
  stoppable?: boolean;
  confirmation?: ChatConfirmation | null;
}

/** The box of the bar with the tab over it. */
function box({ tab, onPress = () => undefined, ...props }: ShownProps) {
  return createElement(ChatMessageInput, {
    ...props,
    top: createElement(
      "div",
      { className: "fc-chat-line" },
      createElement(CommandBarErrand, { tab, isShown: false, onPress }),
    ),
    onSend: () => undefined,
    onStop: () => undefined,
  });
}

function button(label: string, onClick: () => void) {
  return createElement(
    "button",
    { key: label, type: "button", className: "btn btn-ghost btn-sm", onClick },
    label,
  );
}

/** The bar, and over it what gives the tab its lines and the box its words, and how often the tab was pressed. */
function Tried() {
  const [tab, setTab] = useState<ErrandTab | null>(null);
  const [confirmation, setConfirmation] = useState<ChatConfirmation | null>(
    null,
  );
  const [presses, setPresses] = useState(0);
  const before = createElement(
    "div",
    { className: "flex flex-wrap items-center gap-4" },
    Object.entries(TABS).map(([label, next]) =>
      button(label, () => setTab(next)),
    ),
    button("Confirm", () => setConfirmation(LARGER)),
    createElement("p", null, `The tab was pressed: ${presses}`),
  );
  return barWith(
    box({
      tab,
      confirmation,
      onPress: () => setPresses((count) => count + 1),
    }),
    before,
  );
}

export const states: PartState[] = [
  {
    name: "working",
    draw: () => barWith(box({ tab: CHANGING, stoppable: true })),
  },
  {
    name: "done",
    draw: () => barWith(box({ tab: DONE, confirmation: LARGER })),
  },
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
