"use client";

import { notFound } from "next/navigation";
import { createElement, useEffect } from "react";

import { useTheme } from "@frame/ui/service/theme.service.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";
import {
  SYSTEM_DARK_THEME,
  SYSTEM_LIGHT_THEME,
} from "@frame/ui/type/theme.types.ts";

import { sheetOf } from "./sheet-list.ts";

const sheet = sheetOf(
  import.meta.glob<PartState[]>(
    ["../../../../packages/ui/src/**/*.states.ts", "../**/*.states.ts"],
    { eager: true, import: "states" },
  ),
);

/** `/parts`: a link to each state of each part. */
export function PartList() {
  return createElement(
    "ul",
    null,
    [...sheet].flatMap(([part, states]) =>
      states.map(({ name, wholePage, noPicture }) => {
        const address = `/parts/${part}/${name}`;
        return createElement(
          "li",
          { key: address },
          createElement(
            "a",
            {
              href: address,
              "data-whole-page": wholePage,
              "data-no-picture": noPicture,
            },
            `${part} ${name}`,
          ),
        );
      }),
    ),
  );
}

/** `/parts/<part>/<state>`: one state alone on the ground of the theme. */
export function DrawnState(props: {
  part: string;
  state: string;
  /** The theme of this drawing, `light` or `dark`; without one it is the page's own. */
  look?: string;
}) {
  const { show } = useTheme();
  useEffect(() => {
    if (props.look === "light") show(SYSTEM_LIGHT_THEME);
    if (props.look === "dark") show(SYSTEM_DARK_THEME);
  }, [props.look, show]);

  const state = sheet.get(props.part)?.find(({ name }) => name === props.state);
  if (state === undefined) notFound();
  // As high as the window, or the ground would end below the part.
  return createElement(
    "div",
    { className: "min-h-screen p-6" },
    createElement(state.draw),
  );
}
