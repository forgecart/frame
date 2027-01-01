"use client";

import {
  createContext,
  createElement,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";

import { useOpenShop } from "../person/person-provider.ts";
import { createDomainsStore } from "./domains-store.ts";
import type { Domains } from "./domains.ts";

/** Makes a maker of the calls; null where there is nobody to ask. */
type DomainsSource = (() => Domains) | null;

const DomainsContext = createContext<DomainsSource | undefined>(undefined);

/** Hands down whom a page asks for the shop's own domains. */
export function DomainsProvider({
  source,
  children,
}: {
  source: DomainsSource;
  children?: ReactNode;
}) {
  return createElement(DomainsContext, { value: source }, children);
}

/**
 * The own domains of the open shop, and the ways to read them again, to enter one
 * and to take one back. Each call of it has a list of its own, so a page calls it
 * once and hands the rest down. It needs a `PersonProvider`.
 */
export function useDomains() {
  const source = useContext(DomainsContext);
  if (source === undefined) throw new Error("This needs a DomainsProvider.");
  const [store] = useState(() => createDomainsStore(source));
  const { connect, ...known } = useStore(store);
  const id = useOpenShop().shop?.id ?? null;
  // Before the browser paints, so that no name of the shop before is seen under the new one.
  useLayoutEffect(() => connect(), [connect, id]);
  return known;
}
