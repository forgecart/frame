"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";

import type { Chats } from "@frame/data/chat/chats.ts";
import { sampleChats } from "@frame/data/chat/sample-chats.ts";
import type { SampleState } from "@frame/data/sample-data.ts";

const ChatsContext = createContext<Chats | null | undefined>(undefined);

/** Says whom an open page asks for its conversations with the assistant. */
export function ChatsSource({
  sample,
  children,
}: {
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
  children?: ReactNode;
}) {
  // It stays the same one while the page is open.
  const [chats] = useState(() =>
    sample === null ? null : sampleChats(sample),
  );
  return createElement(ChatsContext, { value: chats }, children);
}

/** Whom a conversation is asked of; null where there is nobody. */
export function useChats(): Chats | null {
  const chats = useContext(ChatsContext);
  if (chats === undefined) throw new Error("useChats() needs a ChatsSource.");
  return chats;
}
