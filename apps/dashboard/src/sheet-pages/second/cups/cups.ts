import { createElement } from "react";

import { SampleList } from "../../sample-page.ts";

export function Cups() {
  return createElement(SampleList, {
    lines: ["Cup on the left", "Cup on the right"],
  });
}
