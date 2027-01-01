import { createElement, Fragment } from "react";

import {
  PersonProvider,
  useAuth,
  useOpenShop,
  useSessionCheck,
} from "@frame/data/person/person-provider.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

function button(label: string, onClick: () => void) {
  return createElement(
    "button",
    { type: "button", className: "btn btn-ghost btn-sm", onClick },
    label,
  );
}

/** The name of the open shop, the check that reads it, and the way out. */
function Tried() {
  const { name } = useOpenShop();
  const { check } = useSessionCheck();
  const { logout } = useAuth();
  return createElement(
    Fragment,
    null,
    createElement("p", { "data-testid": "open-shop-name" }, name),
    button("Check", () => void check()),
    button("Sign out", logout),
  );
}

export const states: PartState[] = [
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(PersonProvider, null, createElement(Tried)),
  },
];
