import { createElement, Fragment, useState } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { StreamTurnFailed } from "./stream-turn-failed.tsx";

/** The message over a line that counts the presses of its button. */
function Counted() {
  const [presses, setPresses] = useState(0);
  return createElement(
    Fragment,
    null,
    createElement(StreamTurnFailed, {
      onRetry: () => setPresses((count) => count + 1),
    }),
    createElement("p", null, `Tried again ${presses} times`),
  );
}

export const states: PartState[] = [
  { name: "rest", draw: () => createElement(Counted) },
];
