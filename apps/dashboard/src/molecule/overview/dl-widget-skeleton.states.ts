import { createElement } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import type { DlWidgetSkeletonShape } from "../../type/overview/design-language.types.ts";
import { DlWidgetSkeleton } from "./dl-widget-skeleton.tsx";

const stateOf = (shape: DlWidgetSkeletonShape): PartState => ({
  name: shape,
  draw: () => createElement(DlWidgetSkeleton, { spec: { shape } }),
});

export const states: PartState[] = [
  stateOf("chart"),
  stateOf("rank"),
  stateOf("rows"),
  stateOf("band"),
  stateOf("ring"),
  stateOf("strip"),
  stateOf("stack"),
  // The drawing of `stack` with other numbers.
  { ...stateOf("grid"), noPicture: true },
];
