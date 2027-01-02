import {
  createElement,
  Fragment,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import { DataProvider } from "@frame/data/data.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import { ConfirmModal } from "@frame/ui/atom/confirm-modal/confirm-modal.tsx";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { RightbarProvider } from "../../service/rightbar.service.ts";
import { SidebarMenuProvider } from "../../service/sidebar-menu.service.ts";
import { SidebarPlateProvider } from "../../service/sidebar-plate.service.ts";
import { StreamChatProvider } from "../../service/stream-chat.service.ts";
import { CommandBarTool } from "./command-bar-tool.tsx";
import { CommandBar } from "./command-bar.tsx";

type Places = ComponentProps<typeof CommandBar>["places"];

/** So many lines that the page runs on under the glass. */
const LINES = Array.from({ length: 60 }, (_, index) => `Line ${index + 1}`);

/** A window of the dashboard with the bar at its foot, and with `before` over the lines of its page. */
function windowWith(places: Places, before?: ReactNode) {
  const column = createElement(
    "div",
    { id: "layout-content", className: "min-h-0 flex-1 overflow-y-auto" },
    before,
    LINES.map((line) => createElement("p", { key: line }, line)),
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
      places,
    }),
  );
  const frame = createElement(
    "div",
    { className: "fixed inset-0" },
    createElement("div", { className: "size-full" }, surface),
  );
  // The menu over the bar has no page here: its rows are tried in a state of its own.
  const page = createElement(
    SidebarPlateProvider,
    null,
    createElement(
      StreamChatProvider,
      null,
      createElement(
        RightbarProvider,
        null,
        createElement(
          SidebarMenuProvider,
          { pages: [], address: "/dashboard" },
          frame,
        ),
      ),
    ),
  );
  // Data of its own: the server that the pictures are taken from gives none.
  return createElement(
    DataProvider,
    { sample: "signed-in" },
    createElement(PersonProvider, null, page),
  );
}

function button(label: string, look: string, onClick?: () => void) {
  return createElement(
    "button",
    { type: "button", className: `btn ${look} btn-sm`, onClick },
    label,
  );
}

const filled: Places = {
  conversation: () =>
    createElement("div", {
      className: "bg-base-100 border-base-300 rounded-box h-12.5 w-full border",
    }),
  changeLog: () => button("Changes", "btn-ghost"),
  publish: () => button("Publish", "btn-primary"),
};

/** Nothing stands in the places. */
const free: Places = { conversation: null, changeLog: null, publish: null };

/** A box that gets higher and back, and a tool in it that comes and goes. */
function Tried() {
  const [high, setHigh] = useState(false);
  const [stands, setStands] = useState(true);
  return createElement(
    "div",
    {
      className:
        "bg-base-100 border-base-300 rounded-box flex h-12.5 w-full items-center border",
      style: high ? { height: 200 } : undefined,
    },
    button("Grow", "btn-ghost grow", () => setHigh(!high)),
    button("Tool", "btn-ghost", () => setStands(!stands)),
    createElement(CommandBarTool, { stands }, button("Hammer", "btn-ghost")),
  );
}

/** A box to write in, and a button that asks a question over the page. */
function Asking() {
  const [asks, setAsks] = useState(false);
  const answer = () => setAsks(false);
  return createElement(
    Fragment,
    null,
    createElement("textarea", { "aria-label": "Text" }),
    button("Ask", "btn-ghost", () => setAsks(true)),
    asks &&
      createElement(ConfirmModal, {
        title: "Delete this product?",
        message: "It is removed from your store. This cannot be undone.",
        onConfirmed: answer,
        onCancelled: answer,
      }),
  );
}

export const states: PartState[] = [
  { name: "rest", wholePage: true, draw: () => windowWith(free) },
  { name: "filled", wholePage: true, draw: () => windowWith(filled) },
  {
    name: "tried",
    noPicture: true,
    draw: () =>
      windowWith(
        { conversation: Tried, changeLog: null, publish: null },
        createElement(Asking),
      ),
  },
];
