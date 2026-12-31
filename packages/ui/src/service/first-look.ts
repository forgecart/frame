import {
  DEFAULT_SHELL_LAYOUT,
  SHELL_LAYOUT_OPTIONS,
} from "../type/stream/shell-layout.types.ts";
import { THEMES } from "../type/theme.types.ts";

/** Where the browser keeps the appearance, for every page of the dashboard. */
export const APPEARANCE_KEY = "__FORGECART_APPEARANCE_v1__";

const named = THEMES.filter(({ mode }) => mode !== "auto").map(
  ({ id, mode }) => ({ id, mode }),
);
const layouts = SHELL_LAYOUT_OPTIONS.map(({ id }) => id);

/**
 * A script for the head of a page. The server does not know what this browser
 * chose, so its page names no theme: this writes the theme, light or dark and the
 * layout on `<html>` before anything is painted. From then on the store in
 * `theme.service.ts` writes the same three.
 */
export const FIRST_LOOK = `{
  let kept;
  try {
    kept = JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)}));
  } catch {}
  const theme = ${JSON.stringify(named)}.find(({ id }) => id === kept?.theme);
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const { dataset } = document.documentElement;
  if (theme) dataset.theme = theme.id;
  dataset.mode = theme?.mode ?? (dark ? "dark" : "light");
  dataset.layout = ${JSON.stringify(layouts)}.find((id) => id === kept?.layout) ?? ${JSON.stringify(DEFAULT_SHELL_LAYOUT)};
}`;
