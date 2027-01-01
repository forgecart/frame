import { createElement, Fragment, useState, type ReactNode } from "react";

import { DataProvider } from "@frame/data/data.ts";
import type { Domains } from "@frame/data/domains/domains.ts";
import { sampleDomains, SEVERAL_DOMAINS } from "@frame/data/domains/sample.ts";
import { DomainsProvider } from "@frame/data/domains/use-domains.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import type { SampleState } from "@frame/data/sample-data.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { SettingsDomains } from "./settings-domains.tsx";

/** The page with the domains of `source`, and `below` under it. */
function pageOf(source: () => Domains, below?: ReactNode) {
  // Data of its own: the server that the pictures are taken from gives none.
  return createElement(
    DataProvider,
    { sample: "signed-in" },
    createElement(
      PersonProvider,
      null,
      createElement(
        DomainsProvider,
        { source },
        createElement(SettingsDomains),
        below,
      ),
    ),
  );
}

/** The clock of a picture stands still, so this answer waits for no timer. */
const severalAtOnce = (): Domains => ({
  ...sampleDomains("domains-several"),
  read: async () => SEVERAL_DOMAINS,
});

/**
 * The page over two lines, which count for every maker: how often the domains were
 * read, and how many were connected and disconnected.
 */
function Counted({ sample }: { sample: SampleState }) {
  const [readings, setReadings] = useState(0);
  const [connected, setConnected] = useState(0);
  const [disconnected, setDisconnected] = useState(0);
  const source = (): Domains => {
    const domains = sampleDomains(sample);
    return {
      ...domains,
      read(options) {
        setReadings((count) => count + 1);
        return domains.read(options);
      },
      async enter(name, use) {
        const domain = await domains.enter(name, use);
        setConnected((count) => count + 1);
        return domain;
      },
      async takeBack(name) {
        await domains.takeBack(name);
        setDisconnected((count) => count + 1);
      },
    };
  };
  return pageOf(
    source,
    createElement(
      Fragment,
      null,
      createElement("p", { "data-testid": "domains-readings" }, readings),
      createElement(
        "p",
        { "data-testid": "domains-writes" },
        `${connected} connected, ${disconnected} disconnected`,
      ),
    ),
  );
}

const counted = (name: string, sample: SampleState): PartState => ({
  name,
  noPicture: true,
  draw: () => createElement(Counted, { sample }),
});

export const states: PartState[] = [
  { name: "several", draw: () => pageOf(severalAtOnce) },
  counted("none", "domains-none"),
  counted("moving", "domains-moving"),
  counted("failed", "domains-failed"),
  counted("silent", "domains-silent"),
  counted("refused", "domains-refused"),
  counted("connect", "domains-waiting"),
];
