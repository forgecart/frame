import { createElement, type ComponentProps } from "react";

import { DataProvider } from "@frame/data/data.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { StreamShell } from "./stream-shell.tsx";

/** What the server read where nobody answered it. */
const unconfirmed: ComponentProps<typeof PersonProvider>["read"] = {
  session: null,
  person: null,
  shops: null,
  rights: null,
  unconfirmed: true,
};

/** The frame around an open page, with the notice; `sample` says what the next check hears. */
function shellWith(sample: ComponentProps<typeof DataProvider>["sample"]) {
  const props = {
    read: unconfirmed,
    children: createElement(
      "div",
      { className: "fixed inset-0" },
      createElement(
        StreamShell,
        { pages: [], address: "/dashboard" },
        createElement("h1", null, "Open page"),
      ),
    ),
  };
  return createElement(
    DataProvider,
    { sample },
    createElement(PersonProvider, props),
  );
}

export const states: PartState[] = [
  {
    name: "answers-again",
    noPicture: true,
    draw: () => shellWith("signed-in"),
  },
  { name: "refused", noPicture: true, draw: () => shellWith("refused") },
];
