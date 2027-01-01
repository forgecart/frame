import { createElement, type ComponentProps } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { CardSkeleton } from "./card-skeleton.tsx";

const stateOf = (
  name: string,
  props: ComponentProps<typeof CardSkeleton>,
): PartState => ({ name, draw: () => createElement(CardSkeleton, props) });

export const states: PartState[] = [
  stateOf("kpi", { preset: "kpi", label: "Sales today" }),
  stateOf("chart", { preset: "chart", label: "Sales today" }),
  stateOf("stack", { preset: "stack" }),
  stateOf("rank", { preset: "rank" }),
  stateOf("grid", { preset: "grid" }),
  stateOf("band", { preset: "band" }),
  {
    ...stateOf("five-rows", { preset: "stack", rows: 5 }),
    noPicture: true,
  },
];
