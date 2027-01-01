import { createElement, type ComponentProps } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { DlList } from "./dl-list.tsx";

const stateOf = (
  name: string,
  props: Partial<ComponentProps<typeof DlList>>,
): PartState => ({
  name,
  draw: () =>
    createElement(DlList, {
      ariaLabel: "People",
      columns: ["avatar", "text", "badge", "actions"],
      ...props,
    }),
});

export const states: PartState[] = [
  stateOf("rows", {
    rows: [
      {
        id: "mira",
        name: "Mira Sample",
        sub: "mira@shop.example",
        badge: { label: "New", tone: "info", classes: "badge-info" },
      },
      {
        id: "joon",
        name: "Joon Example",
        sub: "joon@shop.example",
        badge: { label: "Active", tone: "success", classes: "badge-success" },
      },
      {
        id: "ada",
        name: "Ada Pattern",
        sub: "ada@shop.example",
        badge: { label: "Waiting", tone: "warning", classes: "badge-warning" },
      },
    ],
  }),
  stateOf("loading", { loading: true, rowCount: 3 }),
];
