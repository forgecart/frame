import { createElement, Fragment, useState } from "react";

import { ConfirmModal } from "@frame/ui/atom/confirm-modal/confirm-modal.tsx";

import { SamplePage } from "../sample-page.ts";

const LINES = Array.from({ length: 60 }, (_, index) => `Line ${index + 1}`);

/** A page that can ask a question, can get longer and can lose its title. */
export function Long() {
  const [title, setTitle] = useState("Long page");
  const [saved, setSaved] = useState(0);
  const [added, setAdded] = useState(0);
  const [asks, setAsks] = useState(false);
  const button = (label: string, onClick: () => void) =>
    createElement(
      "button",
      { type: "button", className: "btn btn-sm", onClick },
      label,
    );
  const actions = createElement(
    Fragment,
    null,
    button("Delete", () => setAsks(true)),
    button(saved === 0 ? "Save" : `Save ${saved}`, () => setSaved(saved + 1)),
  );
  return createElement(
    Fragment,
    null,
    createElement(
      SamplePage,
      { title, about: "Lines", actions },
      createElement(
        Fragment,
        null,
        createElement(
          "div",
          { className: "flex gap-2" },
          button("Longer", () => setAdded(added + 1)),
          button("Without a title", () => setTitle("")),
        ),
        createElement(
          "ul",
          { style: { paddingBottom: added * 1000 } },
          LINES.map((line) =>
            createElement("li", { key: line, className: "h-10" }, line),
          ),
        ),
      ),
    ),
    asks &&
      createElement(ConfirmModal, {
        title: "Delete this page?",
        message: "This is a sample page, so nothing is deleted.",
        onConfirmed: () => setAsks(false),
        onCancelled: () => setAsks(false),
      }),
  );
}
