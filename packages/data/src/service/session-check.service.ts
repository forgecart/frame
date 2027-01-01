import { createStore, type StoreApi } from "zustand/vanilla";

import { SessionCheckOutcome } from "../type/auth.types.ts";
import { classifySessionCheckFailure } from "../util/session-check.util.ts";
import type { AuthService } from "./auth.service.ts";

/**
 * Where a person signs in: at the program in front of the dashboard. `returnTo` is
 * the page they wanted, and the sign-in continues there.
 */
export function signInAddress(returnTo?: string): string {
  if (returnTo === undefined) return "/_forgecart/sign-in";
  return `/_forgecart/sign-in?${new URLSearchParams({ return: returnTo })}`;
}

/** Where a person signs out: the program in front of the dashboard ends the sign-in there. */
export function signOutAddress(): string {
  return "/_forgecart/sign-out";
}

interface SessionCheckState {
  /** The latest check got no verdict: the page says so and offers the check again. */
  readonly unconfirmed: boolean;
  /** The latest check is still running. */
  readonly checking: boolean;
  /**
   * Runs one check and says whether the page may stay open: `false` only for a
   * refused session, with the person on the way to sign in.
   */
  check(returnTo?: string): Promise<boolean>;
}

/**
 * The check of the session: before a page opens, and again when the person asks for it.
 *
 * One check is two reads: the session and, for a session the engine answers for,
 * once for each page the person, their shops and their rights. Its outcome decides.
 * A REFUSED session is forgotten and leads to `signInAddress`. A CONFIRMED one
 * opens the page. An UNCONFIRMED one, where the check got no verdict, opens it too,
 * its session kept, and `unconfirmed` is raised until a later check settles. A slow
 * connection is not a sign-out.
 */
export function createSessionCheck(
  auth: AuthService,
  goTo: (address: string) => void,
  unconfirmed = false,
): StoreApi<SessionCheckState> {
  /**
   * Counts the checks. Two of them can overlap, and only the latest one settles
   * `unconfirmed` and `checking`: an older one that answers late must not raise
   * or lower the notice over a newer verdict.
   */
  let generation = 0;

  async function outcomeOf(): Promise<SessionCheckOutcome> {
    try {
      if (!(await auth.me())) return SessionCheckOutcome.REFUSED;
      await auth.ensureFreshPerson();
      return SessionCheckOutcome.CONFIRMED;
    } catch (fault) {
      return classifySessionCheckFailure(fault);
    }
  }

  return createStore<SessionCheckState>()((set) => ({
    unconfirmed,
    checking: false,
    async check(returnTo) {
      generation += 1;
      const own = generation;
      set({ checking: true });
      const outcome = await outcomeOf();
      if (own === generation)
        set({
          checking: false,
          unconfirmed: outcome === SessionCheckOutcome.UNCONFIRMED,
        });
      // Whichever check hears a refusal: a refused session never comes back.
      if (outcome !== SessionCheckOutcome.REFUSED) return true;
      auth.forget();
      goTo(signInAddress(returnTo));
      return false;
    },
  }));
}
