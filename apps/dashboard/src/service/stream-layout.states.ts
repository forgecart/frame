import { useRouter } from "next/navigation";
import { createElement, Fragment } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { useStreamLayout } from "./stream-layout.service.ts";

function button(label: string, onClick: () => void) {
  return createElement(
    "button",
    { type: "button", className: "btn btn-ghost btn-sm", onClick },
    label,
  );
}

/** The two layouts to switch between, and the page read again from the server. */
function Tried() {
  const { switchTo } = useStreamLayout();
  const { refresh } = useRouter();
  return createElement(
    Fragment,
    null,
    button("Stream", () => void switchTo("stream")),
    button("Classic", () => void switchTo("classic")),
    button("Read again", () => refresh()),
  );
}

export const states: PartState[] = [
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
