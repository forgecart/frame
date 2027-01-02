import { createElement, Fragment, useState } from "react";

import { useOpenShop } from "@frame/data/person/person-provider.ts";

import { SamplePage } from "../sample-page.ts";

const NEW_NAME = "Blue Bowls";

/** Gives the open shop another name. With the first button nobody takes a failure, with the second the page does. */
export function Save() {
  const { renameStore } = useOpenShop();
  const [taken, setTaken] = useState(false);
  const button = (label: string, onClick: () => void) =>
    createElement(
      "button",
      { type: "button", className: "btn btn-sm", onClick },
      label,
    );
  return createElement(
    SamplePage,
    { title: "Save", about: "Name of the shop" },
    createElement(
      Fragment,
      null,
      createElement(
        "div",
        { className: "flex gap-2" },
        button("Save", () => void renameStore(NEW_NAME)),
        button(
          "Save and take it",
          () => void renameStore(NEW_NAME).catch(() => setTaken(true)),
        ),
      ),
      taken && createElement("p", null, "The page took it"),
    ),
  );
}
