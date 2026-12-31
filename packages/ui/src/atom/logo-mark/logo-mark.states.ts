import { createElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { LogoMark } from "./logo-mark.tsx";

export const states: PartState[] = [
  {
    name: "rest",
    draw: () => createElement(LogoMark, { className: "text-primary size-7" }),
  },
];
