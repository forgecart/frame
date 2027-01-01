import { createElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { PageSkeleton } from "./page-skeleton.tsx";
import type { PageSkeletonLayout } from "./page-skeleton.types.ts";

const LAYOUTS: readonly PageSkeletonLayout[] = [
  "detail-8-4",
  "detail-3-2",
  "form-stack",
  "settings-card",
];

export const states: PartState[] = [
  ...LAYOUTS.map((layout) => ({
    name: layout,
    wholePage: true,
    draw: () => createElement(PageSkeleton, { layout }),
  })),
  // A page that keeps its own head up, and has more cards than the two of each layout.
  ...LAYOUTS.map((layout) => ({
    name: `${layout}-without-head`,
    noPicture: true,
    draw: () =>
      createElement(PageSkeleton, { layout, header: false, sections: 4 }),
  })),
];
