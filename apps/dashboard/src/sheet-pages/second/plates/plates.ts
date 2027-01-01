import { createElement } from "react";

import { SampleList } from "../../sample-page.ts";

export function Plates() {
  return createElement(SampleList, { lines: ["Plate on top", "Plate below"] });
}
