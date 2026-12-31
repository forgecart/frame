"use client";

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createStore, useStore, type StoreApi } from "zustand";

import {
  DEFAULT_SHELL_LAYOUT,
  isShellLayout,
  type ShellLayout,
} from "../type/stream/shell-layout.types.ts";
import {
  DARK_THEMES,
  SYSTEM_THEME,
  THEMES,
  type BorderStyle,
  type GlassStyle,
  type RadiusStyle,
} from "../type/theme.types.ts";
import { APPEARANCE_KEY } from "./first-look.ts";
import { localStorageService } from "./local-storage.service.ts";

/** What the browser keeps. Nothing sets the corners, the edges and the glass yet: they stay as they were kept. */
interface AppearanceState {
  theme: string;
  radius: RadiusStyle;
  border: BorderStyle;
  glass: GlassStyle;
  layout: ShellLayout;
}

interface ThemeState extends AppearanceState {
  /** The machine asks for the dark. */
  systemPrefersDark: boolean;
  setTheme(theme: string): void;
  show(theme: string): void;
  setLayout(layout: ShellLayout): void;
  follow(event: Pick<StorageEvent, "key" | "newValue">): void;
}

const defaultState: AppearanceState = {
  theme: SYSTEM_THEME,
  radius: "default",
  border: "thin",
  glass: "frosted",
  layout: DEFAULT_SHELL_LAYOUT,
};

/** The browser may still keep the name of a theme that is gone: that one reads as System. */
function known(theme: string): string {
  return THEMES.some((one) => one.id === theme) ? theme : SYSTEM_THEME;
}

function resolveDark(theme: string, systemPrefersDark: boolean): boolean {
  if (theme === SYSTEM_THEME) return systemPrefersDark;
  return DARK_THEMES.includes(theme);
}

/** What a page looks like with these choices, on a machine that asks for the dark or does not. */
export function lookOf({ theme, systemPrefersDark, layout }: ThemeState) {
  const named = known(theme);
  return {
    theme: named,
    isDarkTheme: resolveDark(named, systemPrefersDark),
    layout,
  };
}

/** The choices that `read` finds, as far as they can be read. */
function kept(read: () => unknown): Partial<AppearanceState> {
  try {
    const found = Object.entries(read() ?? {}).filter(([field, value]) =>
      field === "layout" ? isShellLayout(value) : field in defaultState,
    );
    return Object.fromEntries(found);
  } catch {
    // The text is broken, or this browser lets no page keep anything.
    return {};
  }
}

/**
 * Appearance preferences applied to <html>: the theme (`data-theme`, and whether
 * it is light or dark, `data-mode`) and the shell LAYOUT (`data-layout`), one
 * record for each browser, so a merchant's choice survives a reload.
 *
 * Its first state is the standard, which is what the server draws with.
 */
export function createThemeStore(
  storage: Pick<
    typeof localStorageService,
    "getObject" | "setObject"
  > = localStorageService,
): StoreApi<ThemeState> {
  const store = createStore<ThemeState>()((set, get) => {
    function choose(choice: Partial<AppearanceState>): void {
      set(choice);
      const { theme, radius, border, glass, layout } = get();
      const chosen: AppearanceState = { theme, radius, border, glass, layout };
      try {
        storage.setObject(APPEARANCE_KEY, chosen);
      } catch {
        // This browser lets no page keep anything: the choice holds as long as the page is open.
      }
    }
    return {
      ...defaultState,
      systemPrefersDark: false,
      setTheme: (theme) => choose({ theme }),
      /** Draws the page in this theme and keeps nothing: the next page has the person's own again. */
      show: (theme) => set({ theme }),
      setLayout: (layout) => choose({ layout }),
      /**
       * Another page of this browser took another appearance: this one looks like it, and keeps its layout.
       * It writes nothing down. Two pages with two layouts would answer each other without end.
       */
      follow({ key, newValue }) {
        if (key !== APPEARANCE_KEY || newValue === null) return;
        set({ ...kept(() => JSON.parse(newValue)), layout: get().layout });
      },
    };
  });
  store.setState(kept(() => storage.getObject(APPEARANCE_KEY)));
  return store;
}

/** Writes the look on `html`. Light or dark and the layout are always there: what is drawn otherwise in the dark, or in one of the layouts, asks for them alone. */
function apply(html: HTMLElement, state: ThemeState): void {
  const { theme, isDarkTheme, layout } = lookOf(state);
  if (theme === SYSTEM_THEME) html.removeAttribute("data-theme");
  else html.setAttribute("data-theme", theme);
  html.setAttribute("data-mode", isDarkTheme ? "dark" : "light");
  html.setAttribute("data-layout", layout);
}

const ThemeContext = createContext<StoreApi<ThemeState> | null>(null);

/** Keeps the appearance of an open page and hands it down to `useTheme()`. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createThemeStore());

  useEffect(() => {
    const machine = window.matchMedia("(prefers-color-scheme: dark)");
    const ask = () => store.setState({ systemPrefersDark: machine.matches });
    const follow = (event: StorageEvent) => store.getState().follow(event);

    ask();
    apply(document.documentElement, store.getState());
    const stop = store.subscribe((state) =>
      apply(document.documentElement, state),
    );
    machine.addEventListener("change", ask);
    window.addEventListener("storage", follow);
    return () => {
      stop();
      machine.removeEventListener("change", ask);
      window.removeEventListener("storage", follow);
    };
  }, [store]);

  return createElement(ThemeContext, { value: store }, children);
}

/** The appearance of the open page, and the way to choose another. */
export function useTheme() {
  const store = useContext(ThemeContext);
  if (store === null) throw new Error("useTheme() needs a ThemeProvider.");
  const state = useStore(store);
  return {
    ...lookOf(state),
    setTheme: state.setTheme,
    show: state.show,
    setLayout: state.setLayout,
  };
}
