import { createElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { Skeleton } from "./skeleton.tsx";

export const states: PartState[] = [
  { name: "text", draw: () => createElement(Skeleton) },
  {
    name: "line",
    draw: () => createElement(Skeleton, { variant: "line", width: "40%" }),
  },
  {
    name: "rect",
    draw: () =>
      createElement(Skeleton, {
        variant: "rect",
        width: "12rem",
        height: "8rem",
      }),
  },
  {
    name: "circle",
    draw: () => createElement(Skeleton, { variant: "circle" }),
  },
  { name: "three-lines", draw: () => createElement(Skeleton, { repeat: 3 }) },
];
