"use client";

import { createElement, type ComponentType, type ReactNode } from "react";

import { DataProvider } from "@frame/data/data.ts";
import { FirstStepsSource } from "@frame/data/first-steps/use-first-steps.ts";
import type { SampleState } from "@frame/data/sample-data.ts";
import { ThemeProvider } from "@frame/ui/service/theme.service.ts";
import { ToastProvider } from "@frame/ui/service/toast.service.ts";

import { ChatsSource } from "../data/chats-source.ts";
import { DomainsSource } from "../data/domains-source.ts";
import { PublishSource } from "../data/publish-source.ts";
import { StreamLayoutProvider } from "../service/stream-layout.service.ts";
import { StreamProvider } from "../service/stream.service.ts";

/** What lives as long as a page is open, the outermost first: one line for each store. */
const PROVIDERS: readonly ComponentType<{
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
  /** The server was told to show the guide to the first steps. */
  guide: boolean;
  children: ReactNode;
}>[] = [
  ThemeProvider,
  ToastProvider,
  StreamProvider,
  StreamLayoutProvider,
  PublishSource,
  FirstStepsSource,
  DomainsSource,
  ChatsSource,
];

/** Hands down to every page what lives as long as it is open. */
export function Providers({
  sample,
  guide,
  children,
}: {
  sample: SampleState | null;
  guide: boolean;
  children: ReactNode;
}): ReactNode {
  return createElement(
    DataProvider,
    { sample },
    PROVIDERS.reduceRight<ReactNode>((inside, Provider) => {
      const props = { sample, guide, children: inside };
      return createElement(Provider, props);
    }, children),
  );
}
