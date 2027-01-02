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

import { useData } from "../data.ts";
import {
  openShopOf,
  storeNameOf,
  type NameStorage,
} from "../service/channel.service.ts";
import { has } from "../service/permission.service.ts";
import {
  personServices,
  type PersonServices,
  type ReadOnServer,
} from "./person-services.ts";

const PersonContext = createContext<PersonServices | null>(null);

/** It is looked up at each call: a server has none, and a browser may refuse it. */
const browserStorage: NameStorage = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
};

const NO_RIGHTS: readonly string[] = [];

/** Hands down who is signed in and which shop is open, beginning with what the server read for this page. */
export function PersonProvider({
  read,
  children,
}: {
  read?: ReadOnServer;
  children: ReactNode;
}) {
  const data = useData();
  // With a full load of the next page nothing of the person stays in the browser's memory.
  const [services] = useState(() =>
    personServices(
      data,
      (address) => window.location.assign(address),
      read,
      browserStorage,
    ),
  );
  // After the first drawing, which has to be the one of the server.
  useEffect(() => services.channel.recallStoreName(), [services]);
  return createElement(PersonContext, { value: services }, children);
}

function useServices(): PersonServices {
  const services = useContext(PersonContext);
  if (services === null) throw new Error("This needs a PersonProvider.");
  return services;
}

/** The person who is signed in and their session, each null while it is not known. */
export function usePerson() {
  const { store } = useServices();
  const person = useStore(store, (state) => state.person);
  const session = useStore(store, (state) => state.session);
  return { person, session };
}

/** The open shop, null while none is loaded, what it is called, and the ways to rename it and to read the shops anew. */
export function useOpenShop() {
  const { store, renameStore, fetchList } = useServices().channel;
  const shop = useStore(store, openShopOf);
  const name = useStore(store, storeNameOf);
  return { shop, name, renameStore, fetchList };
}

/** What the person may do in the open shop: nothing while that is not read. */
export function useRights() {
  const { store } = useServices().channel;
  const rights = useStore(store, (state) => state.rights) ?? NO_RIGHTS;
  return { rights, has: (permission: string) => has(rights, permission) };
}

/** The way out: sign out. */
export function useAuth() {
  const { logout } = useServices().auth;
  return { logout };
}

/** Whether the session still holds, as the latest check found, and the way to check it again. */
export function useSessionCheck() {
  return useStore(useServices().sessionCheck);
}
