import { createElement, useEffect, useState, type MouseEvent } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import {
  SETTINGS_NAV_BANDS,
  type SettingsNavBand,
  type SettingsNavGroup,
  type SettingsNavItem,
} from "../../type/settings.types.ts";
import {
  SETTINGS_PATH,
  settingsFrameBands,
} from "../../util/settings-nav.util.ts";
import { SettingsFrame } from "./settings.tsx";

const [STORE, ACCOUNT] = SETTINGS_NAV_BANDS;

const entry = (label: string, icon: string, word: string): SettingsNavItem => ({
  label,
  icon,
  link: `${SETTINGS_PATH}/${word}`,
});

const group = (title: string, items: SettingsNavItem[]): SettingsNavGroup => ({
  title,
  items,
});

/** `Section <first>` to `Section <last>`. */
const sections = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) =>
    entry(
      `Section ${first + index}`,
      "lucide--box",
      `section-${first + index}`,
    ),
  );

const longMenu: readonly SettingsNavBand[] = [
  {
    ...STORE,
    groups: [group("", sections(1, 30)), group("Access", sections(31, 34))],
  },
  { ...ACCOUNT, groups: [group("", sections(35, 38))] },
];

const shortMenu: readonly SettingsNavBand[] = [
  {
    ...STORE,
    groups: [
      group("", [
        entry("General", "lucide--store", "general"),
        entry("Domains", "lucide--globe", "domains"),
      ]),
    ],
  },
  {
    ...ACCOUNT,
    groups: [group("", [entry("My profile", "lucide--user", "profile")])],
  },
];

/** The frame around a page that is a line in a card. A press on a row opens its address here alone. */
function Tried({
  menu,
  open,
  pressed = false,
}: {
  menu: readonly SettingsNavBand[];
  /** The last word of the address that is open at first. */
  open: string;
  /** The button over the page is pressed once it is drawn. */
  pressed?: boolean;
}) {
  const [url, setUrl] = useState(`${SETTINGS_PATH}/${open}`);
  const [box, setBox] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!pressed) return;
    const button = box?.querySelector<HTMLButtonElement>(
      "button[popovertarget]",
    );
    // A dev server runs an effect twice, and a second press would close the menu.
    if (button?.popoverTargetElement?.matches(":popover-open")) return;
    button?.click();
  }, [box, pressed]);

  function openHere(event: MouseEvent<HTMLDivElement>) {
    const href = (event.target as Element)
      .closest("a[href]")
      ?.getAttribute("href");
    if (!href) return;
    event.preventDefault();
    setUrl(href);
  }

  return createElement(
    "div",
    { ref: setBox, onClick: openHere },
    createElement(
      SettingsFrame,
      { bands: settingsFrameBands(menu), url },
      createElement(
        "div",
        { className: "card" },
        createElement(
          "div",
          { className: "card-body" },
          createElement("p", null, "The page stands here."),
        ),
      ),
    ),
  );
}

export const states: PartState[] = [
  {
    name: "long",
    draw: () =>
      createElement(
        "div",
        {
          className: "overflow-y-auto",
          style: { height: 600 },
          "data-testid": "settings-box",
        },
        createElement(Tried, { menu: longMenu, open: "section-20" }),
      ),
  },
  {
    name: "menu-open",
    draw: () =>
      createElement(Tried, { menu: shortMenu, open: "general", pressed: true }),
  },
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(Tried, { menu: shortMenu, open: "general" }),
  },
];
