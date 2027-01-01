import { createElement } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";
import {
  SYSTEM_DARK_THEME,
  SYSTEM_LIGHT_THEME,
} from "@frame/ui/type/theme.types.ts";

import { ThemePicture } from "./theme-picture.tsx";

/** A picture in the box that the choice of a theme gives it: alone it has no size. */
const stateOf = (name: string, theme: string): PartState => ({
  name,
  draw: () =>
    createElement(
      "div",
      { style: { width: 152 } },
      createElement(
        "span",
        {
          className:
            "rounded-field outline-base-content/15 @container relative block aspect-[8/5] w-full overflow-hidden outline",
        },
        createElement(ThemePicture, { theme, className: "size-full" }),
      ),
    ),
});

export const states: PartState[] = [
  stateOf("light", SYSTEM_LIGHT_THEME),
  stateOf("dark", SYSTEM_DARK_THEME),
];
