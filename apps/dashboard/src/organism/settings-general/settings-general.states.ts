import { createElement, Fragment, type ComponentProps } from "react";

import { DataProvider } from "@frame/data/data.ts";
import {
  PersonProvider,
  useOpenShop,
} from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { SettingsGeneral } from "./settings-general.tsx";

type Read = NonNullable<ComponentProps<typeof PersonProvider>["read"]>;

/** What the server read for a page of Mira's, who owns the shop. */
const known: Read = {
  session: { id: "session-1", emailAddress: "mira@shop.example" },
  person: {
    id: "person-1",
    firstName: "Mira",
    lastName: "Sample",
    emailAddress: "mira@shop.example",
  },
  shops: [{ id: "shop-1", code: "blue-cups", name: "Blue Cups" }],
  rights: ["owner"],
  unconfirmed: false,
};

/** The page below what the dashboard has around it; `sample` says what the engine answers. */
function pageWith(
  sample: ComponentProps<typeof DataProvider>["sample"],
  read: Read = known,
  children = createElement(SettingsGeneral),
) {
  const props = { read, children };
  return createElement(
    DataProvider,
    { sample },
    createElement(PersonProvider, props),
  );
}

/** The page, and below it what the rest of the dashboard calls the open shop. */
function Tried() {
  const { name } = useOpenShop();
  return createElement(
    Fragment,
    null,
    createElement(SettingsGeneral),
    createElement("p", { "data-testid": "open-shop" }, name),
  );
}

export const states: PartState[] = [
  { name: "rest", draw: () => pageWith("signed-in") },
  {
    name: "tried",
    noPicture: true,
    draw: () => pageWith("signed-in", known, createElement(Tried)),
  },
  { name: "silent", noPicture: true, draw: () => pageWith("no-answer") },
  {
    name: "without-rights",
    noPicture: true,
    draw: () => pageWith("without-rights"),
  },
  {
    name: "first-read",
    noPicture: true,
    draw: () => pageWith("signed-in", { ...known, shops: null }),
  },
  {
    name: "not-read",
    noPicture: true,
    draw: () => pageWith("no-answer", { ...known, shops: null }),
  },
];
