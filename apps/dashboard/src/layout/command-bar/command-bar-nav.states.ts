import { createElement, useState, type MouseEvent } from "react";

import { DataProvider } from "@frame/data/data.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import type { PageFile } from "../../page/page-file.ts";
import { RightbarProvider } from "../../service/rightbar.service.ts";
import { SidebarMenuProvider } from "../../service/sidebar-menu.service.ts";
import { SidebarPlateProvider } from "../../service/sidebar-plate.service.ts";
import { StreamChatProvider } from "../../service/stream-chat.service.ts";
import { menuPages } from "../../sheet/menu-pages.ts";
import { CommandBar } from "./command-bar.tsx";

/** A made-up page whose row comes and goes. */
const EXTRA: PageFile = {
  address: "/dashboard/extra",
  title: "Extra",
  menu: {
    section: "Building",
    label: "Extra",
    icon: "lucide--plus",
    place: 11,
  },
  load: () => Promise.reject(new Error("No page is opened here.")),
};

/** A window of the dashboard with the bar at its foot. The heading of its page says the open address, and a button there makes the rows of the menu anew. */
function Tried() {
  const [address, setAddress] = useState("/dashboard");
  const [pages, setPages] = useState(menuPages);

  function openHere(press: MouseEvent): void {
    const link = (press.target as Element).closest("a");
    if (link === null) return;
    press.preventDefault();
    setAddress(link.getAttribute("href") ?? "");
  }

  const column = createElement(
    "div",
    { id: "layout-content", className: "min-h-0 flex-1 overflow-y-auto" },
    createElement("h1", null, address),
    createElement(
      "button",
      {
        type: "button",
        className: "btn btn-sm",
        onClick: () =>
          setPages(
            pages.includes(EXTRA) ? [...menuPages] : [...menuPages, EXTRA],
          ),
      },
      "Another row",
    ),
  );
  const surface = createElement(
    "div",
    { className: "fc-app-surface relative z-10 flex flex-col" },
    createElement(
      "div",
      { className: "relative flex min-h-0 flex-1" },
      createElement(
        "div",
        { className: "flex h-full min-w-0 grow flex-col" },
        column,
      ),
    ),
    createElement(CommandBar, {
      className: "absolute inset-x-0 bottom-0 z-30",
      // No conversation is here to fill the box of the bar.
      places: { conversation: null, changeLog: null, publish: null },
    }),
  );
  return createElement(
    SidebarMenuProvider,
    { pages, address },
    createElement(
      "div",
      { className: "fixed inset-0", onClick: openHere },
      createElement("div", { className: "size-full" }, surface),
    ),
  );
}

/** What stands around the menu in the dashboard. Its data is its own: a server of the sheet may give none. */
function around() {
  const page = createElement(
    SidebarPlateProvider,
    null,
    createElement(
      StreamChatProvider,
      null,
      createElement(RightbarProvider, null, createElement(Tried)),
    ),
  );
  return createElement(
    DataProvider,
    { sample: "signed-in" },
    createElement(PersonProvider, null, page),
  );
}

export const states: PartState[] = [
  { name: "tried", noPicture: true, draw: around },
];
