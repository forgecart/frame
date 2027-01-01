import type { StreamPageTurn } from "../type/stream/stream.types.ts";

/** What the list of the opened pages says of the page in view. */
interface StreamInView {
  /** The shell is on screen and the conversation is running. */
  readonly armed: boolean;
  /** The page turn most in view. */
  readonly centre: string | null;
  pageOf(turnId: string): StreamPageTurn | null;
}

/**
 * WHAT IS OPEN — the page in front of the merchant: what the menus mark.
 *
 * In a conversation the browser's address is no answer. It names the page that
 * was opened last, and that page may be scrolled far out of view. So there the
 * open page is the one in view.
 */
export interface OpenPage {
  /** The address of the open page. */
  readonly url: string;
  /** The open page as a turn of the conversation; `null` before any page is in view. */
  readonly turn: StreamPageTurn | null;
}

/**
 * The opened page that is in view, for `useStream(turnInView)`: it is the same
 * object for as long as nothing changed.
 */
export function turnInView(stream: StreamInView): StreamPageTurn | null {
  if (!stream.armed || stream.centre === null) return null;
  return stream.pageOf(stream.centre);
}

/** The open page, where `address` is the address of the browser: it counts while no page is in view. */
export function openPageOf(
  turn: StreamPageTurn | null,
  address: string,
): OpenPage {
  return { url: turn?.url ?? address, turn };
}
