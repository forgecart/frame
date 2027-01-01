import { createElement, useEffect, useState, type MouseEvent } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import {
  SidebarFlyoutProvider,
  useSidebarFlyout,
} from "../../service/sidebar-flyout.service.ts";
import type { MenuItem, OpenEntry } from "../../type/sidebar.types.ts";
import { SidebarFlyout } from "./sidebar-flyout.tsx";

const plates: MenuItem = { label: "Plates", route: "/dashboard/plates" };

const goods: MenuItem = {
  label: "Goods",
  icon: "lucide--package",
  children: [
    { label: "Cups", route: "/dashboard/cups" },
    plates,
    {
      label: "Bowls",
      route: "/dashboard/bowls",
      badge: { text: "New", class: "badge-primary" },
    },
  ],
};

const visits: MenuItem = {
  label: "Visits",
  icon: "lucide--chart-line",
  route: "/dashboard/visits",
  badge: { text: "Trial", class: "badge-accent" },
  children: [
    { label: "By day", route: "/dashboard/visits", query: { view: "day" } },
    { label: "By place", route: "/dashboard/places" },
  ],
};

interface PieceProps {
  openEntry: OpenEntry | null;
  /** The group whose pages are held open from the start. */
  held?: string;
  /** Hears each press in the piece. */
  onClick?: (press: MouseEvent) => void;
}

/** A made-up piece of the menu with two groups. */
function Entries({ openEntry, held, onClick }: PieceProps) {
  const flyouts = useSidebarFlyout();
  useEffect(() => {
    if (held !== undefined) flyouts.getState().hold(held);
  }, [flyouts, held]);

  return createElement(
    "div",
    {
      id: "layout-sidebar",
      className: "sidebar-menu",
      style: { height: 640 },
      onClick,
    },
    createElement(
      "div",
      {
        className:
          "fc-sidebar-rail fc-sidebar-content w-(--layout-sidebar-small-width)",
        onPointerMove: ({ nativeEvent }) =>
          flyouts.getState().moved(nativeEvent),
      },
      createElement(
        "div",
        { className: "fc-sidebar-menus" },
        createElement(
          "div",
          { className: "fc-sidebar-rail-room" },
          createElement(
            "div",
            { className: "fc-sidebar-rail-entries" },
            [goods, visits].map((group) =>
              createElement(SidebarFlyout, {
                key: group.label,
                className: "fc-sidebar-step",
                group,
                openEntry,
              }),
            ),
          ),
        ),
      ),
    ),
  );
}

const Piece = (props: PieceProps) =>
  createElement(SidebarFlyoutProvider, null, createElement(Entries, props));

/** The piece beside a made-up page, whose heading says which address was opened last and has the focus then. */
function Tried() {
  const [heading, setHeading] = useState<HTMLElement | null>(null);
  const [address, setAddress] = useState("No page yet");

  function openHere(press: MouseEvent): void {
    const link = (press.target as Element).closest("a");
    if (link === null) return;
    press.preventDefault();
    setAddress(link.getAttribute("href") ?? "");
    heading?.focus();
  }

  return createElement(
    "div",
    // The pages of a group have room between the menu and the page.
    { style: { display: "flex", gap: 320 } },
    createElement(Piece, { openEntry: null, onClick: openHere }),
    createElement(
      "div",
      null,
      createElement("h1", { ref: setHeading, tabIndex: -1 }, address),
      createElement("iframe", {
        title: "A small frame",
        srcDoc: "<p>Something in a frame</p>",
        width: 200,
        height: 100,
      }),
    ),
  );
}

export const states: PartState[] = [
  {
    name: "open",
    draw: () =>
      createElement(Piece, {
        openEntry: { item: goods, row: plates },
        held: "Goods",
      }),
  },
  {
    name: "closed",
    draw: () =>
      createElement(Piece, { openEntry: { item: visits, row: null } }),
  },
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
