import { createElement } from "react";

import { useTurn } from "../../util/stream/stream-turn-context.ts";
import { SamplePage } from "../sample-page.ts";

/** The page of the thing that its address names. */
export function Goods() {
  const name = useTurn()?.params.name ?? "";
  return createElement(SamplePage, { title: `Goods: ${name}`, about: "Goods" });
}
