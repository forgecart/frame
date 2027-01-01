"use client";

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";

import { useRights } from "../person/person-provider.ts";
import {
  createPublishStore,
  NOTHING_KNOWN,
  type PublishStore,
} from "./publish-store.ts";
import type { PublishCalls } from "./publish.ts";

interface PublishServices extends PublishStore {
  readonly calls: PublishCalls | null;
}

const PublishContext = createContext<PublishServices | null>(null);

/** Hands down how the last publish stands, from one connection for the whole page. */
export function PublishProvider({
  calls,
  newId,
  children,
}: {
  /** Whom to ask; null where there is nobody. */
  calls: PublishCalls | null;
  /** Makes the id of a publish. */
  newId: () => string;
  children?: ReactNode;
}) {
  const [services] = useState(() => ({
    ...createPublishStore(calls, newId),
    calls,
  }));
  return createElement(PublishContext, { value: services }, children);
}

function useServices(): PublishServices {
  const services = useContext(PublishContext);
  if (services === null) throw new Error("This needs a PublishProvider.");
  return services;
}

const pressNothing = () => Promise.resolve();

/**
 * How the last publish of the open shop stands, whether that locks the next one,
 * the way to start that, and why the last press came to nothing. A person without
 * the right to read it gets nothing, whatever is known, and starts nothing.
 */
export function usePublish() {
  const { store, connect, press } = useServices();
  const mayRead = useRights().has("workspace.deployment.read");
  const known = useStore(store);
  useEffect(() => connect(mayRead), [connect, mayRead]);
  const { state, locked, refusal } = mayRead ? known : NOTHING_KNOWN;
  return { state, locked, refusal, press: mayRead ? press : pressNothing };
}

/** Whom a publish is asked of; null where there is nobody, and then nothing offers one. */
export function usePublishMaker(): PublishCalls | null {
  return useServices().calls;
}
