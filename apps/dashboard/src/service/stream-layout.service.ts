"use client";

// With its ending: Node runs the tests of this file without a build, and finds the name only so.
import { useRouter } from "next/navigation.js";
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { useTheme } from "@frame/ui/service/theme.service.ts";
import {
  SHELL_LAYOUT_PARAM,
  isShellLayout,
  type ShellLayout,
  type ShellLeaveCheck,
  type ShellLeaving,
} from "@frame/ui/type/stream/shell-layout.types.ts";

/** Where the choice is kept. */
interface KeptLayout {
  layout(): ShellLayout;
  setLayout(layout: ShellLayout): void;
}

interface StreamLayout {
  /** Flip to `layout`; `false` when the question about typed words was answered with Cancel. */
  switchTo(layout: ShellLayout): Promise<boolean>;
  /** The shell on screen registers what must be asked before its open pages are destroyed. */
  setLeaveCheck(check: ShellLeaveCheck): void;
  /** The shell that registered `check` is going — a newer shell's check is left alone. */
  clearLeaveCheck(check: ShellLeaveCheck): void;
  /**
   * Whether {@link mayLeave} is going to ask. A window over the page steps aside
   * for the question, and stays where it is when there is none.
   */
  asksBefore(leaving: ShellLeaving): boolean;
  /** Whether the open pages may go; `false` when the question was answered with Cancel. */
  mayLeave(leaving: ShellLeaving): Promise<boolean>;
}

/**
 * THE SHELL'S LAYOUT, and the one way to flip it.
 *
 * The preference itself is the theme's — the per-browser appearance record —
 * and these rules are what the shell and the Layout control read and write it
 * through. A flip draws the content column anew and the open pages with it, so
 * `switchTo` first runs the leave check the shell registered: it asks once
 * before typed words are lost, and a refusal leaves the layout as it was.
 * Signing out takes the whole frame, and another store the pages in it: both ask
 * the same way (`mayLeave`).
 */
export function createStreamLayout(theme: KeptLayout): StreamLayout {
  let leaveCheck: ShellLeaveCheck | null = null;

  async function mayLeave(leaving: ShellLeaving): Promise<boolean> {
    return leaveCheck === null || leaveCheck.mayLeave(leaving);
  }

  return {
    async switchTo(layout) {
      if (layout === theme.layout()) return true;
      if (!(await mayLeave("switch"))) return false;
      theme.setLayout(layout);
      return true;
    },
    setLeaveCheck(check) {
      leaveCheck = check;
    },
    clearLeaveCheck(check) {
      if (leaveCheck === check) leaveCheck = null;
    },
    asksBefore: (leaving) => leaveCheck !== null && leaveCheck.asks(leaving),
    mayLeave,
  };
}

/**
 * The layout that `?layout=classic` (or `=stream`) in `address` asks for, and the
 * address without that word; all else of it stays letter by letter. `null` and the
 * address as it is when the word is missing or names no layout.
 */
export function askedLayout(address: string): {
  layout: ShellLayout | null;
  address: string;
} {
  const [, path, query = "", hash] =
    /^([^?#]*)(?:\?([^#]*))?(.*)$/s.exec(address) ?? [];
  const layout = new URLSearchParams(`?${query}`).get(SHELL_LAYOUT_PARAM);
  if (!isShellLayout(layout)) return { layout: null, address };
  const others = query
    .split("&")
    .filter((word) => !new URLSearchParams(`?${word}`).has(SHELL_LAYOUT_PARAM))
    .join("&");
  return {
    layout,
    address: `${path}${others === "" ? "" : `?${others}`}${hash}`,
  };
}

/** The rules over the layout of the page, which `follow` tells them whenever it is another. */
function rulesOver(layout: ShellLayout, setLayout: KeptLayout["setLayout"]) {
  let now = layout;
  function follow(next: ShellLayout): void {
    now = next;
  }
  const rules = createStreamLayout({
    layout: () => now,
    setLayout(next) {
      follow(next);
      setLayout(next);
    },
  });
  return { rules, follow };
}

const StreamLayoutContext = createContext<StreamLayout | null>(null);

/**
 * Hands the rules of the layout down to `useStreamLayout()`.
 *
 * `?layout=` in the address the dashboard is opened with sets the preference
 * once — the way out for a merchant who cannot reach the control. The parameter
 * is taken off the address, so a reload does not apply it again over a later flip.
 */
export function StreamLayoutProvider({ children }: { children?: ReactNode }) {
  const router = useRouter();
  const { layout, setLayout } = useTheme();
  const [{ rules, follow }] = useState(() => rulesOver(layout, setLayout));

  useEffect(() => follow(layout), [follow, layout]);

  useEffect(() => {
    const asked = askedLayout(window.location.href);
    if (asked.layout === null) return;
    setLayout(asked.layout);
    router.replace(asked.address, { scroll: false });
  }, [router, setLayout]);

  return createElement(StreamLayoutContext, { value: rules }, children);
}

/** The layout of the open page, and the one way to another. */
export function useStreamLayout() {
  const rules = useContext(StreamLayoutContext);
  if (rules === null)
    throw new Error("useStreamLayout() needs a StreamLayoutProvider.");
  const { layout } = useTheme();
  return { layout, ...rules };
}
