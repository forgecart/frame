import { createElement } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { ThemePicker } from "./theme-picker.tsx";

export const states: PartState[] = [
  { name: "rest", draw: () => createElement(ThemePicker) },
];
