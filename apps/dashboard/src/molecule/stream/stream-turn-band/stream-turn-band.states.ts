import {
  createElement,
  Fragment,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";

import { PageHeader } from "@frame/ui/molecule/page-header/page-header.tsx";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { turnHeadingOf } from "../../../util/stream/stream-heading.ts";
import { StreamTurnBand } from "./stream-turn-band.tsx";

type Head = ComponentProps<typeof PageHeader>;

/** What the frame of a page says about the row of its bar. */
const FRAME = {
  "--fc-stream-turn-pill-row":
    "calc(var(--spacing) * 3 + 0.5rem + var(--size-field, 0.25rem) * 6)",
  "--fc-stream-turn-bar-min": "30rem",
  "--fc-stream-turn-bar-inset":
    "max(5%, min(10%, (100% - var(--fc-stream-turn-bar-min)) / 2))",
} as CSSProperties;

/** The page and the run of its bar share one cell, so the bar takes no room. */
const CELL: CSSProperties = { gridArea: "1 / 1" };

/** The run ends at nine tenths of the page, and the bar with it. */
const RUN: CSSProperties = {
  ...CELL,
  alignSelf: "start",
  minWidth: 0,
  height: "90%",
  pointerEvents: "none",
};

/** A button that counts its presses in its own words. */
function Counter({
  label,
  className = "btn btn-primary btn-sm gap-2",
}: {
  label: string;
  className?: string;
}) {
  const [presses, setPresses] = useState(0);
  return createElement(
    "button",
    { type: "button", className, onClick: () => setPresses(presses + 1) },
    presses === 0 ? label : `${label} ${presses}`,
  );
}

/** A button with a menu that hangs below it while the focus is in it. */
function More() {
  return createElement(
    "div",
    { className: "dropdown dropdown-end" },
    createElement(
      "button",
      { type: "button", className: "btn btn-outline btn-sm gap-2" },
      "More",
    ),
    createElement(
      "ul",
      {
        tabIndex: -1,
        className:
          "dropdown-content menu bg-base-100 rounded-box z-1 w-52 p-2 shadow-sm",
      },
      ["Copy", "Print", "Archive", "Delete"].map((label) =>
        createElement(
          "li",
          { key: label },
          createElement(Counter, { label, className: "" }),
        ),
      ),
    ),
  );
}

/** One long page with its head, and the bar over it once the page is drawn. */
function Turn(head: Head) {
  const [page, setPage] = useState<HTMLElement | null>(null);
  const heading = page && turnHeadingOf(page);
  return createElement(
    "article",
    { "data-stream-turn": "", style: FRAME },
    createElement(
      "div",
      { style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)" } },
      createElement(
        "div",
        { style: RUN },
        heading &&
          createElement(StreamTurnBand, { heading, page, title: head.title }),
      ),
      createElement(
        "div",
        { ref: setPage, className: "min-w-0", style: CELL },
        createElement(PageHeader, head),
        createElement("div", { style: { height: 3000 } }),
      ),
    ),
  );
}

/** The window with the one column that scrolls, and what stands outside of it. */
function inColumn(pages: ReactNode, outside?: ReactNode) {
  return createElement(
    "div",
    { className: "fixed inset-0 flex flex-col" },
    createElement(
      "div",
      { id: "layout-content", className: "min-h-0 flex-1 overflow-y-auto" },
      pages,
    ),
    outside,
  );
}

const tried: Head = {
  title: "Blue cup",
  breadcrumbs: [
    { label: "Goods", route: "/dashboard/goods" },
    { label: "Blue cup" },
  ],
  actions: createElement(
    Fragment,
    null,
    createElement(Counter, {
      label: "Preview",
      className: "btn btn-ghost btn-sm gap-2",
    }),
    createElement(Counter, { label: "Save" }),
  ),
};

/** A page that can be taken away, whatever stands in its bar. */
function Tried() {
  const [shown, setShown] = useState(true);
  return inColumn(
    shown && createElement(Turn, tried),
    createElement(
      "button",
      {
        type: "button",
        className: "fixed right-4 bottom-4",
        onClick: () => setShown(false),
      },
      "Take the page away",
    ),
  );
}

/** The bar comes only once the page was scrolled, and no picture of the sheet scrolls. */
const stateOf = (name: string, draw: () => ReactNode): PartState => ({
  name,
  noPicture: true,
  draw,
});

export const states: PartState[] = [
  stateOf("tried", () => createElement(Tried)),
  stateOf("no-room", () =>
    inColumn(
      createElement(Turn, {
        title: "A cup of blue clay with a white rim and a very long name",
        actions: createElement(Counter, {
          label: "Publish this change to every page of the shop",
        }),
      }),
    ),
  ),
  stateOf("many-buttons", () =>
    inColumn(
      createElement(Turn, {
        title: "Blue cup",
        actions: createElement(
          Fragment,
          null,
          ["Preview", "Duplicate", "Archive"].map((label) =>
            createElement(Counter, {
              key: label,
              label,
              className: "btn btn-ghost btn-sm gap-2",
            }),
          ),
          createElement(Counter, { label: "Save" }),
        ),
      }),
    ),
  ),
  stateOf("menu", () =>
    inColumn(
      createElement(Turn, { title: "Blue cup", actions: createElement(More) }),
    ),
  ),
  stateOf("two-pages", () =>
    inColumn(
      createElement(
        Fragment,
        null,
        createElement(Turn, {
          title: "Blue cup",
          actions: createElement(Counter, { label: "Save" }),
        }),
        createElement(Turn, {
          title: "Red plate",
          actions: createElement(Counter, { label: "Send" }),
        }),
      ),
    ),
  ),
];
