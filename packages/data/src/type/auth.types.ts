import type { Person, Session } from "../person/person.ts";

/** What is known of the person who is signed in. */
export interface AuthState {
  readonly session: Session | null;
  readonly person: Person | null;
}

/** What one check of the session concluded. */
export const SessionCheckOutcome = {
  /** The engine answered for the session: it stands. */
  CONFIRMED: "CONFIRMED",
  /** The engine refused the session: the person signs in again. */
  REFUSED: "REFUSED",
  /**
   * The check got no verdict (an answer that came too late, a lost connection, a
   * read that was given up, a failure that is not a refusal): the session and the
   * page stand, and the check is offered again.
   */
  UNCONFIRMED: "UNCONFIRMED",
} as const;
export type SessionCheckOutcome =
  (typeof SessionCheckOutcome)[keyof typeof SessionCheckOutcome];

/**
 * The window the engine holds between two accepted requests of a link for one
 * address. The page to sign in counts it down, since a repeat within it is
 * answered silently.
 */
export const LOGIN_LINK_RESEND_COOLDOWN_SECONDS = 30;
