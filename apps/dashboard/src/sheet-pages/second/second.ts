import { createElement, Fragment, type ReactNode } from "react";

import { SamplePage } from "../sample-page.ts";

/** Stays while the pane in it is swapped. */
export function Second({ children }: { children?: ReactNode }) {
  return createElement(
    SamplePage,
    { title: "Second page", about: "Shelf" },
    createElement(
      Fragment,
      null,
      createElement(
        "nav",
        { className: "flex gap-4" },
        ["cups", "plates"].map((pane) =>
          createElement(
            "a",
            {
              key: pane,
              className: "link",
              href: `/dashboard/samples/second/${pane}`,
            },
            pane === "cups" ? "Cups" : "Plates",
          ),
        ),
      ),
      children,
    ),
  );
}
