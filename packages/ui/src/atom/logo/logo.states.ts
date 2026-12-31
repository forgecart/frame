import { createElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { Logo } from "./logo.tsx";

export const states: PartState[] = [
  {
    name: "rest",
    draw: () => createElement(Logo, { className: "text-base-content h-6" }),
  },
];
