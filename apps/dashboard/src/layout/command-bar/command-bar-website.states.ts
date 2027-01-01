import { createElement, Fragment } from "react";

import { DataProvider } from "@frame/data/data.ts";
import {
  PersonProvider,
  useSessionCheck,
} from "@frame/data/person/person-provider.ts";
import type { Shop } from "@frame/data/shop/shop.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { CommandBarWebsite } from "./command-bar-website.tsx";

const shop: Shop = { id: "shop-1", code: "blue-cups", name: "Blue Cups" };

/** The link as it stands in the bar. */
function link() {
  return createElement(CommandBarWebsite, {
    className: "btn btn-ghost btn-sm btn-square me-2",
  });
}

/** The link of a page for which the server read this shop. */
function linkTo(open: Shop) {
  const props = {
    read: {
      session: null,
      person: null,
      shops: [open],
      rights: null,
      unconfirmed: false,
    },
    children: link(),
  };
  // Data of its own: the server that the pictures are taken from gives none.
  return createElement(
    DataProvider,
    { sample: "signed-in" },
    createElement(PersonProvider, props),
  );
}

/** The link, and the check that reads the shop. */
function Tried() {
  const { check } = useSessionCheck();
  return createElement(
    Fragment,
    null,
    link(),
    createElement(
      "button",
      {
        type: "button",
        className: "btn btn-ghost btn-sm",
        onClick: () => void check(),
      },
      "Check",
    ),
  );
}

export const states: PartState[] = [
  {
    name: "connected",
    draw: () =>
      linkTo({ ...shop, siteAddress: "https://blue-cups.shop.example" }),
  },
  { name: "not-connected", draw: () => linkTo(shop) },
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(PersonProvider, null, createElement(Tried)),
  },
];
