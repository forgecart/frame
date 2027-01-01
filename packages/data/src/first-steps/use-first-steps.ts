"use client";

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useOpenShop } from "../person/person-provider.ts";
import type { SampleState } from "../sample-data.ts";
import type { FirstSteps } from "./first-steps.ts";
import { sampleFirstSteps } from "./sample.ts";
import { makeFirstSteps, type FirstStepsStore } from "./store.ts";

const FirstStepsContext = createContext<FirstStepsStore | null>(null);

/** Hands down which first steps of the open shop are done, from one store for the whole dashboard. */
export function FirstStepsProvider({
  source,
  children,
}: {
  /** Whom to ask; null where there is nobody. */
  source: FirstSteps | null;
  children?: ReactNode;
}) {
  const [store] = useState(() =>
    source === null ? null : makeFirstSteps(source),
  );
  useEffect(() => () => store?.getState().end(), [store]);
  return createElement(FirstStepsContext, { value: store }, children);
}

/** Where there is no store, nothing ever changes. */
const neverChanges = () => () => {};

/**
 * Which first steps of the open shop are done, and the ways to ask for them and to
 * put the guide away; null where there is nobody to ask. It needs a `PersonProvider`.
 */
export function useFirstSteps() {
  const store = useContext(FirstStepsContext);
  const id = useOpenShop().shop?.id ?? null;
  useEffect(() => store?.getState().shopIs(id), [store, id]);
  return useSyncExternalStore(
    store?.subscribe ?? neverChanges,
    () => store?.getState() ?? null,
    () => store?.getInitialState() ?? null,
  );
}

/** Whom a page asks for the first steps: nobody, unless the server was told to show the guide. */
export function sourceFor({
  guide,
  sample,
}: {
  /** The server was told to show the guide. */
  guide: boolean;
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
}): FirstSteps | null {
  return guide && sample !== null ? sampleFirstSteps(sample) : null;
}

/** Says whom an open page asks for the first steps, and hands down which are done. */
export function FirstStepsSource({
  guide,
  sample,
  children,
}: Parameters<typeof sourceFor>[0] & { children?: ReactNode }) {
  const [source] = useState(() => sourceFor({ guide, sample }));
  return createElement(FirstStepsProvider, { source }, children);
}
