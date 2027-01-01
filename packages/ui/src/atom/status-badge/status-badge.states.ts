import { createElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import type { StatusBadgeMap } from "../../type/status-badge.types.ts";
import { StatusBadge } from "./status-badge.tsx";

/** The states of a made-up web address. */
const ADDRESS_STATES: StatusBadgeMap = {
  draft: { label: "Draft", tone: "neutral" },
  securing: { label: "Getting its certificate", tone: "info" },
  live: { label: "Live", tone: "success" },
  waiting: { label: "Waiting for your entry", tone: "warning" },
  taken: { label: "Used by another store", tone: "error" },
  "live-with-icon": { label: "Live", tone: "success", icon: "lucide--check" },
  "securing-with-icon": {
    label: "Getting its certificate",
    tone: "info",
    icon: "lucide--check",
  },
};

/** The badge of one value; `live` draws the turning ring. */
function badgeOf(value: string, live?: boolean) {
  return createElement(StatusBadge, { map: ADDRESS_STATES, value, live });
}

export const states: PartState[] = [
  { name: "neutral", draw: () => badgeOf("draft") },
  { name: "info", draw: () => badgeOf("securing") },
  { name: "success", draw: () => badgeOf("live") },
  { name: "warning", draw: () => badgeOf("waiting") },
  { name: "error", draw: () => badgeOf("taken") },
  { name: "with-icon", draw: () => badgeOf("live-with-icon") },
  { name: "turning", draw: () => badgeOf("securing-with-icon", true) },
  // The map does not have this value.
  { name: "unknown", noPicture: true, draw: () => badgeOf("on-hold") },
  // In a box without width a badge is as narrow as its text lets it be.
  {
    name: "no-width",
    noPicture: true,
    draw: () =>
      createElement(
        "div",
        { style: { width: 0 } },
        badgeOf("waiting"),
        badgeOf("securing"),
        badgeOf("on-hold"),
        // Without the classes of the part: the style sheet alone holds its line.
        createElement(
          "span",
          { className: "badge badge-sm" },
          "Waiting for your entry",
        ),
      ),
  },
];
