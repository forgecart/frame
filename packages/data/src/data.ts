"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";

import type { People, SignIn } from "./person/person.ts";
import { NO_DATA, sampleData, type SampleState } from "./sample-data.ts";
import type { Shops } from "./shop/shop.ts";

/** All that the dashboard asks for. A call that fails throws a `DataFault`. */
export interface Data {
  readonly signIn: SignIn;
  readonly people: People;
  readonly shops: Shops;
}

const DataContext = createContext<Data | null>(null);

/** Hands the data of an open page down to `useData()`. */
export function DataProvider({
  sample,
  children,
}: {
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
  children?: ReactNode;
}) {
  const [data] = useState(() => (sample === null ? null : sampleData(sample)));
  return createElement(DataContext, { value: data }, children);
}

/** The data of the open page. */
export function useData(): Data {
  const data = useContext(DataContext);
  if (data === null) throw new Error(NO_DATA);
  return data;
}
