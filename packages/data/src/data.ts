"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";

import type { People, SignIn } from "./person/person.ts";
import {
  NO_DATA,
  SAMPLE_COOKIE,
  sampleData,
  type SampleState,
} from "./sample-data.ts";

/** All that the dashboard asks for. A call that fails throws a `DataFault`. */
export interface Data {
  readonly signIn: SignIn;
  readonly people: People;
}

const DataContext = createContext<Data | null>(null);

/** The next page is asked for in the state in which this one ended. */
function keepInCookie(state: SampleState): void {
  document.cookie = `${SAMPLE_COOKIE}=${state}; path=/; SameSite=Lax`;
}

/** Hands the data of an open page down to `useData()`. */
export function DataProvider({
  sample,
  children,
}: {
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
  children?: ReactNode;
}) {
  const [data] = useState(() =>
    sample === null ? null : sampleData(sample, keepInCookie),
  );
  return createElement(DataContext, { value: data }, children);
}

/** The data of the open page. */
export function useData(): Data {
  const data = useContext(DataContext);
  if (data === null) throw new Error(NO_DATA);
  return data;
}
