import type { Origin } from "@frame/data/chat/chats.ts";

import { urlPath } from "./stream/stream-url.ts";

/** A longer path is not taken along with a message. */
const MOST_BYTES = 512;

/**
 * Where a person stands who sends a message, by the address of the page in view: its path alone, because
 * what stands behind it can hold a search or a name. No page knows its version yet.
 */
export function originOf(url: string | null): Origin {
  const path = url === null ? null : urlPath(url);
  const isTaken =
    path !== null &&
    path.startsWith("/") &&
    new TextEncoder().encode(path).length <= MOST_BYTES;
  return { path: isTaken ? path : null, liveVersion: null };
}
