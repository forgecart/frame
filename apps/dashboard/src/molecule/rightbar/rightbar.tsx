"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type TransitionEvent,
} from "react";

import { SHELL_LAYOUT_OPTIONS } from "@frame/ui/type/stream/shell-layout.types.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { useRightbar } from "../../service/rightbar.service.ts";
import { useStreamLayout } from "../../service/stream-layout.service.ts";
import { ThemePicker } from "../theme-picker/theme-picker.tsx";
import { words } from "./words.ts";

/** What leads to the drawer: the profile menu's button, or on a phone the button of the menu it stands in. */
const WAYS_IN = ".fc-profile-menu-host button, .fc-nav-opener";

/** It stands on the page, and in nothing that is shut. */
function isInReach(element: HTMLElement): boolean {
  return element.isConnected && element.closest("[inert]") === null;
}

/**
 * The Theme drawer: the choice of the shell's layout and of the colour theme.
 *
 * The drawer is a checkbox and its overlay is that checkbox's label; whether it is open is
 * the store's (service/rightbar.service.ts), so a row of a menu can open it. An open one
 * closes with the shell it stood in.
 *
 * THE KEYBOARD GOES WHERE THE DRAWER IS, whoever opened it: once it is drawn open the focus
 * stands on its close control, Escape closes it, and closing gives the focus back to what
 * held it before. Where that button is gone, or shut away in a phone's menu that has closed,
 * what leads to it now takes the focus. An opener inside the drawer itself (its own
 * checkbox) is nothing to go back to.
 */
export function Rightbar() {
  const said = useWords(words);
  const { isOpen, set } = useRightbar();
  const { layout: current, switchTo } = useStreamLayout();

  const host = useRef<HTMLDivElement>(null);
  const closeControl = useRef<HTMLButtonElement>(null);
  /** What held the focus when the drawer opened. */
  const opener = useRef<HTMLElement>(null);

  /**
   * It has been opened once. The themes' pictures come with that and stay: each is written in
   * its theme's own typeface, which no page has to load before somebody asks for them.
   */
  const [hasBeenOpen, setHasBeenOpen] = useState(isOpen);
  if (isOpen && !hasBeenOpen) setHasBeenOpen(true);

  // Opened: what held the focus is remembered, and the focus comes to the drawer, at once where
  // the side is shown without a transition, else at `onShown`. Closed: it goes back to what
  // held it, or to what stands in its place.
  useEffect(() => {
    if (isOpen) {
      const active = document.activeElement;
      const outside =
        active instanceof HTMLElement && !host.current?.contains(active);
      opener.current = outside && active !== document.body ? active : null;
      closeControl.current?.focus();
      return;
    }
    const before = opener.current;
    opener.current = null;
    if (before === null) return;
    [before, ...document.querySelectorAll<HTMLElement>(WAYS_IN)]
      .find(isInReach)
      ?.focus();
  }, [isOpen]);

  useLayoutEffect(() => () => set(false), [set]);

  /** Escape closes the drawer, and nothing else that is open. */
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    set(false);
  }

  /**
   * The side turned visible. The drawer's style keeps it hidden through the delay of its own
   * transition, and a hidden control takes no focus, so the focus comes in when the style says
   * the side is shown, not on a guess of when that is. The start of the transition can fall on
   * its last hidden frame; its end then brings the focus in.
   */
  function onShown(event: TransitionEvent<HTMLElement>): void {
    const side = event.currentTarget;
    if (event.target !== side || event.propertyName !== "visibility") return;
    if (side.matches(":focus-within")) return;
    if (isOpen) closeControl.current?.focus();
  }

  return (
    <div ref={host} className="drawer drawer-end">
      <input
        id="layout-rightbar-drawer"
        className="drawer-toggle"
        type="checkbox"
        checked={isOpen}
        onChange={(event) => set(event.target.checked)}
      />
      <div
        className="drawer-side z-[50]"
        onKeyDown={onKeyDown}
        onTransitionStart={onShown}
        onTransitionEnd={onShown}
      >
        <label
          htmlFor="layout-rightbar-drawer"
          aria-label={said.close}
          className="drawer-overlay"
          aria-hidden="true"
        />
        <div className="text-base-content flex h-full w-80 max-w-full flex-col sm:w-96">
          <div className="border-base-300/60 flex h-16 min-h-16 items-center justify-between border-b px-5">
            <p className="text-lg font-medium">{said.theme}</p>
            <button
              ref={closeControl}
              type="button"
              className="btn btn-ghost btn-sm btn-circle"
              aria-label={said.close}
              data-testid="rightbar-close"
              onClick={() => set(false)}
            >
              <span className="iconify lucide--x size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-6 overflow-y-auto p-5">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <p className="text-base-content text-sm font-medium">
                  {said.layout}
                </p>
                <p className="text-base-content/60 text-xs">
                  {said.layoutHint}
                </p>
              </div>
              <div className="join w-full">
                {SHELL_LAYOUT_OPTIONS.map(({ id, label, icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`btn join-item flex-1 gap-1.5 max-sm:px-2 ${current === id ? "btn-primary" : "btn-soft"}`}
                    aria-pressed={current === id}
                    data-testid={`layout-option-${id}`}
                    // A flip that would lose typed words asks first; Cancel leaves the layout as it was.
                    onClick={() => void switchTo(id)}
                  >
                    <span className={`iconify ${icon} size-4`} />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <p className="text-base-content text-sm font-medium">
                  {said.theme}
                </p>
                <p className="text-base-content/60 text-xs">{said.themeHint}</p>
              </div>
              {hasBeenOpen && <ThemePicker />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
