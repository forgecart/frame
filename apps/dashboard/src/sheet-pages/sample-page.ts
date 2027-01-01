import { createElement, type MouseEvent, type ReactNode } from "react";

import { PageHeader } from "@frame/ui/molecule/page-header/page-header.tsx";

import { useTurn } from "../util/stream/stream-turn-context.ts";

/** Where a sample page leads to. The last one is outside of the dashboard, so the browser opens it by itself. */
const LINKS = [
  ["First page", "/dashboard/samples/first"],
  ["Second page", "/dashboard/samples/second/cups"],
  ["Third page", "/dashboard/samples/third"],
  ["Long page", "/dashboard/samples/long"],
  ["Cup", "/dashboard/samples/goods/cup"],
  ["Plate", "/dashboard/samples/goods/plate"],
  ["All parts", "/parts"],
];

/** As in a list with rows that are pressed too: a press on the link is not one on the row. */
function keepFromRow(event: MouseEvent) {
  event.stopPropagation();
}

function card(title: string, ...inside: readonly ReactNode[]) {
  return createElement(
    "section",
    { className: "card card-border" },
    createElement(
      "div",
      { className: "card-body" },
      createElement("h2", { className: "card-title" }, title),
      ...inside,
    ),
  );
}

/** A head with the page's own address, and three cards: the ways on, a box to write into, and what the page is about. */
export function SamplePage({
  title,
  about,
  actions,
  children,
}: {
  title: string;
  /** The title of the third card. */
  about: string;
  /** The buttons in the head. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const turn = useTurn();
  return createElement(
    "div",
    { className: "flex flex-col gap-4" },
    createElement(PageHeader, {
      title,
      breadcrumbs: [
        { label: "Samples", route: "/dashboard/samples/first" },
        { label: title },
      ],
      meta: [{ label: "Address", value: turn?.url ?? "", mono: true }],
      actions,
    }),
    card(
      "Pages",
      createElement(
        "nav",
        { className: "flex flex-wrap gap-4" },
        LINKS.map(([label, href]) =>
          createElement(
            "a",
            { key: href, href, className: "link", onClick: keepFromRow },
            label,
          ),
        ),
      ),
    ),
    card(
      "Notes",
      createElement("input", { className: "input", "aria-label": "Notes" }),
    ),
    card(about, children),
  );
}

/** The made-up data of a page: some lines. */
export function SampleList({ lines }: { lines: readonly string[] }) {
  return createElement(
    "ul",
    null,
    lines.map((line) => createElement("li", { key: line }, line)),
  );
}
