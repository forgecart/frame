import { createElement, Fragment, useState } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { useLeaving } from "./leaving.ts";

function button(label: string, onClick: () => void) {
  return createElement("button", { type: "button", onClick }, label);
}

/** A line over the bar that can be taken away and shown again, and how often its button was pressed. */
function Tried() {
  const [words, setWords] = useState<string | null>("No connection");
  const [presses, setPresses] = useState(0);
  const { shown, isLeaving, leavingRef } = useLeaving(words);

  const line =
    shown !== null &&
    createElement(
      "div",
      {
        ref: leavingRef,
        className: `fc-chat-piece flex items-center gap-2 text-xs ${isLeaving ? "fc-chat-piece-out" : ""}`,
      },
      shown,
      button("Retry", () => setPresses(presses + 1)),
    );
  return createElement(
    Fragment,
    null,
    createElement(
      "div",
      { className: "flex gap-2" },
      button("Show", () => setWords("No connection")),
      button("Take away", () => setWords(null)),
    ),
    createElement(
      "footer",
      {
        className: "fc-command-bar relative isolate min-h-16",
        style: { marginTop: 200 },
      },
      createElement("div", { className: "fc-command-bar-pieces" }, line),
    ),
    createElement("p", null, `Retry was pressed: ${presses}`),
  );
}

export const states: PartState[] = [
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
