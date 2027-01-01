import { createElement, Fragment } from "react";

import { DataProvider } from "@frame/data/data.ts";
import { DataFault } from "@frame/data/fault.ts";
import {
  PersonProvider,
  useSessionCheck,
} from "@frame/data/person/person-provider.ts";
import type {
  DeploymentTold,
  LastPublish,
  PublishCalls,
} from "@frame/data/publish/publish.ts";
import { PublishProvider } from "@frame/data/publish/use-publish.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";
import { randomUuid } from "@frame/ui/util/secure-context.util.ts";

import { CommandBarSite } from "./command-bar-site.tsx";
import { CommandBarWebsite } from "./command-bar-website.tsx";

/** A shop whose last publish stands like this. */
function toldOf(state: LastPublish["state"]): DeploymentTold {
  const startedAt = new Date("2026-05-31T11:58:00Z");
  const publishedAt = new Date("2026-05-31T12:00:00Z");
  return {
    updatedAt: publishedAt,
    address: "https://blue-cups.shop.example",
    live: { id: "publish-1", publishedAt },
    last: {
      id: state === "live" ? "publish-1" : "publish-2",
      versionId: "version-1",
      state,
      startedAt,
      failure: null,
    },
    preparation: null,
    takenDown: false,
  };
}

/** Nobody answers a press here. */
function noAnswer(): Promise<never> {
  return Promise.reject(
    new DataFault({ code: "unavailable", kind: "no-answer" }),
  );
}

/** Tells `told` at once and then nothing more; without it nothing at all. No timer runs: the clock of a picture stands still. */
function callsThatTell(told?: DeploymentTold): PublishCalls {
  return {
    watchDeployment(take, signal) {
      if (told !== undefined) take(told, "following");
      return new Promise((over) => {
        signal.addEventListener("abort", () => over(), { once: true });
      });
    },
    prepare: noAnswer,
    publish: noAnswer,
    readDeployment: noAnswer,
  };
}

/** The button of a person who may do everything, with `calls` to ask. */
function buttonWith(calls: PublishCalls | null) {
  const props = {
    read: {
      session: null,
      person: null,
      shops: null,
      rights: ["owner"],
      unconfirmed: false,
    },
    children: createElement(
      PublishProvider,
      { calls, newId: randomUuid },
      createElement(CommandBarSite),
    ),
  };
  // Data of its own: the server that the pictures are taken from gives none.
  return createElement(
    DataProvider,
    { sample: "signed-in" },
    createElement(PersonProvider, props),
  );
}

/** The check that reads the shop and the rights, the button, and the way to the site. */
function Tried() {
  const { check } = useSessionCheck();
  return createElement(
    Fragment,
    null,
    createElement(
      "button",
      {
        type: "button",
        className: "btn btn-ghost btn-sm",
        onClick: () => void check(),
      },
      "Check",
    ),
    createElement(CommandBarSite),
    createElement(CommandBarWebsite, {
      className: "btn btn-ghost btn-sm btn-square me-2",
    }),
  );
}

export const states: PartState[] = [
  { name: "rest", draw: () => buttonWith(callsThatTell(toldOf("live"))) },
  {
    name: "building",
    draw: () => buttonWith(callsThatTell(toldOf("building"))),
  },
  {
    name: "deploying",
    noPicture: true,
    draw: () => buttonWith(callsThatTell(toldOf("starting"))),
  },
  {
    name: "not-told",
    noPicture: true,
    draw: () => buttonWith(callsThatTell()),
  },
  { name: "nobody-to-ask", noPicture: true, draw: () => buttonWith(null) },
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(PersonProvider, null, createElement(Tried)),
  },
];
