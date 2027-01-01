import { createElement } from "react";

import { SampleList, SamplePage } from "../sample-page.ts";

export function Third() {
  return createElement(
    SamplePage,
    { title: "Third page", about: "Bowls" },
    createElement(SampleList, { lines: ["Deep bowl", "Flat bowl"] }),
  );
}
