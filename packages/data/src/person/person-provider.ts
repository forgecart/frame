"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";

import { useData } from "../data.ts";
import {
  personServices,
  type PersonServices,
  type ReadOnServer,
} from "./person-services.ts";

const PersonContext = createContext<PersonServices | null>(null);

/** Hands down who is signed in, beginning with what the server read for this page. */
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
    personServices(data, (address) => window.location.assign(address), read),
  );
  return createElement(PersonContext, { value: services }, children);
}

function useServices(): PersonServices {
  const services = useContext(PersonContext);
  if (services === null) throw new Error("This needs a PersonProvider.");
  return services;
}

/** The person who is signed in, null while that is not known, and the way to rename them. */
export function usePerson() {
  const { store, admin } = useServices();
  const person = useStore(store, (state) => state.person);
  return { person, updateProfile: admin.updateProfile };
}

/** The ways in and out: ask for a link, open it, sign out. */
export function useAuth() {
  const { requestLoginLink, loginWithLink, logout } = useServices().auth;
  return { requestLoginLink, loginWithLink, logout };
}

/** Whether the session still holds, as the latest check found, and the way to check it again. */
export function useSessionCheck() {
  return useStore(useServices().sessionCheck);
}
