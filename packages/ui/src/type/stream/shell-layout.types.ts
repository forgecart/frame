/**
 * The two ways the content column shows the pages. Everything around it is the same:
 * the menu and the command bar along the bottom edge.
 *
 * - `stream` — one conversation: every opened page is a turn appended at its foot,
 *   and the older ones stay above, with what was said between them;
 * - `classic` — the open page alone.
 */
export type ShellLayout = "stream" | "classic";

/** One choice of the layout: the profile menu's switch and the Theme drawer's Layout control. */
export interface ShellLayoutOption {
  id: ShellLayout;
  label: string;
  icon: string;
}

/** The choices, in the order both draw them. */
export const SHELL_LAYOUT_OPTIONS: readonly ShellLayoutOption[] = [
  { id: "stream", label: "Stream", icon: "lucide--rows-3" },
  { id: "classic", label: "Classic", icon: "lucide--panel-bottom" },
];

/**
 * What takes the open pages away: signing out, which takes the whole frame, another store or
 * one just created, which leave the frame standing, and a switch of the layout, which draws
 * the column anew.
 */
export type ShellLeaving = "switch" | "sign-out" | "store" | "new-store";

/** What the frame on screen answers before its open pages go. */
export interface ShellLeaveCheck {
  /** Something would be lost, so {@link mayLeave} is going to ask. */
  asks(leaving: ShellLeaving): boolean;
  /** Resolves `false` when everything is to stay. */
  mayLeave(leaving: ShellLeaving): Promise<boolean>;
}

/** The frame's one question, in its words. */
export interface ShellQuestion {
  readonly title: string;
  readonly message: string;
  /** The answer that lets the pages go. */
  readonly yes: string;
}

/**
 * What a navigation says of itself when the frame has asked already about words
 * that are not saved: no page asks again.
 */
export const SHELL_HAS_ASKED = "shell-has-asked";

/** The layout a browser with no stored preference gets. */
export const DEFAULT_SHELL_LAYOUT: ShellLayout = "stream";

/** The address parameter that sets the layout from a link — `?layout=classic`. */
export const SHELL_LAYOUT_PARAM = "layout";

/** Whether a value read off storage or the address names a layout. */
export function isShellLayout(value: unknown): value is ShellLayout {
  return value === "stream" || value === "classic";
}
