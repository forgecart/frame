import { createElement, Fragment } from "react";

import { stepOf } from "@frame/data/domains/step.ts";
import { useDomains } from "@frame/data/domains/use-domains.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

function button(label: string, act: () => Promise<void>) {
  return createElement(
    "button",
    {
      type: "button",
      className: "btn btn-ghost btn-sm",
      // What was refused leaves the list as it is, and that is all there is to see here.
      onClick: () => void act().catch(() => {}),
    },
    label,
  );
}

/** How far the list is, each domain with its step, and the ways to enter one and to take one back. */
function Tried() {
  const { phase, domains, enter, takeBack } = useDomains();
  return createElement(
    Fragment,
    null,
    createElement("p", { "data-testid": "domains-phase" }, phase),
    createElement(
      "ul",
      null,
      domains?.names.map((domain) => {
        const { step } = stepOf(domain, domains.site, domains.names);
        return createElement(
          "li",
          { key: domain.id },
          `${domain.name} ${step}`,
        );
      }),
    ),
    button("Enter", () => enter("new.example.com", "storefront")),
    button("Take back", () => takeBack("shop.example.com")),
  );
}

export const states: PartState[] = [
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(PersonProvider, null, createElement(Tried)),
  },
];
