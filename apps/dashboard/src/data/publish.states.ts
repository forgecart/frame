import { createElement, Fragment } from "react";

import {
  PersonProvider,
  useSessionCheck,
} from "@frame/data/person/person-provider.ts";
import { goToSite } from "@frame/data/publish/publish.ts";
import { usePublish } from "@frame/data/publish/use-publish.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

/** The check that reads the rights of the person. */
function Check() {
  const { check } = useSessionCheck();
  return createElement(
    "button",
    {
      type: "button",
      className: "btn btn-ghost btn-sm",
      onClick: () => void check(),
    },
    "Check",
  );
}

/** How the publish stands, whether that locks the next one, and the address of the live site. */
function Line() {
  const { state, locked } = usePublish();
  const words = [
    state?.step ?? "unknown",
    locked ? "locked" : "free",
    goToSite(state),
  ].filter((word) => word !== null);
  return createElement(
    "p",
    { "data-testid": "publish-state" },
    words.join(" "),
  );
}

/** The button that starts a publish, and why the last press came to nothing. */
function Press() {
  const { locked, refusal, press } = usePublish();
  return createElement(
    Fragment,
    null,
    createElement(
      "button",
      {
        type: "button",
        className: "btn btn-ghost btn-sm",
        disabled: locked,
        onClick: () => void press(),
      },
      "Press",
    ),
    createElement(
      "p",
      { "data-testid": "publish-refusal" },
      refusal && (refusal.text || refusal.kind),
    ),
  );
}

export const states: PartState[] = [
  {
    name: "tried",
    noPicture: true,
    draw: () =>
      createElement(
        PersonProvider,
        null,
        createElement(
          Fragment,
          null,
          createElement(Check),
          createElement(Line),
          createElement(Line),
          createElement(Press),
        ),
      ),
  },
];
