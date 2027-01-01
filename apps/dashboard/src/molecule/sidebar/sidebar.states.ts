import { createElement, useState, type MouseEvent } from "react";

import { DataProvider } from "@frame/data/data.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { RightbarProvider } from "../../service/rightbar.service.ts";
import { SidebarMenuProvider } from "../../service/sidebar-menu.service.ts";
import { SidebarPlateProvider } from "../../service/sidebar-plate.service.ts";
import { menuPages } from "../../sheet/menu-pages.ts";
import { Sidebar } from "./sidebar.tsx";

/** A window of the dashboard with the menu beside its page, whose heading says the open address. */
function Tried() {
  const [address, setAddress] = useState("/dashboard");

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
    createElement("a", { href: "/dashboard/parts" }, "Open Parts"),
  );
  const surface = createElement(
    "div",
    { className: "fc-app-surface relative z-10 flex flex-col" },
    createElement(
      "div",
      { className: "relative flex min-h-0 flex-1" },
      createElement(Sidebar),
      createElement(
        "div",
        { className: "flex h-full min-w-0 grow flex-col" },
        column,
      ),
    ),
  );
  return createElement(
    SidebarMenuProvider,
    { pages: menuPages, address },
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
    createElement(RightbarProvider, null, createElement(Tried)),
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
