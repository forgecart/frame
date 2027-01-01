import { createElement, type CSSProperties, type ReactNode } from "react";

/** What the surface around the bar says of its height. */
const SURFACE = { "--fc-stream-view-h": "100dvh" } as CSSProperties;

/** `parts` where they stand in the dashboard: over the edge of the bar, which is at the foot of the window. */
export function overTheBar(...parts: ReactNode[]) {
  return createElement(
    "div",
    { className: "flex min-h-[calc(100vh-3rem)] flex-col" },
    createElement(
      "footer",
      {
        className:
          "fc-command-bar pointer-events-auto relative isolate mt-auto grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2 px-3 py-2 max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-0.5 max-sm:ps-1.5 max-sm:pe-2 sm:gap-3 sm:px-4 lg:gap-0 lg:px-0",
        style: SURFACE,
      },
      createElement("div", {
        className: "fc-glass absolute inset-0 -z-10 rounded-[inherit]",
        "aria-hidden": true,
      }),
      createElement("div", { className: "flex h-12.5 items-center lg:ps-2" }),
      createElement(
        "div",
        {
          className:
            "grid min-w-0 grid-cols-[max-content_minmax(0,1fr)_max-content] items-end lg:ps-2",
        },
        createElement(
          "div",
          {
            className:
              "block min-w-0 max-lg:col-span-full max-lg:row-start-2 lg:col-start-2 lg:row-start-1",
          },
          createElement(
            "div",
            { className: "fc-command-bar-pieces" },
            ...parts,
          ),
        ),
      ),
    ),
  );
}
