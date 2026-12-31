import type { LinkOutcome, SignIn } from "../person/person.ts";
import { SessionCheckOutcome } from "../type/auth.types.ts";
import { classifySessionCheckFailure } from "../util/session-check.util.ts";
import { resolveReturnTo } from "../util/validator.util.ts";
import type { AdminService } from "./admin.service.ts";
import type { AuthStore } from "./auth-store.service.ts";

const isRefusal = (fault: unknown) =>
  classifySessionCheckFailure(fault) === SessionCheckOutcome.REFUSED;

export function createAuthService(
  signIn: SignIn,
  admin: AdminService,
  store: AuthStore,
) {
  return {
    /**
     * Asks for a mail with a link to sign in. The answer is the same for every
     * address, so nobody learns whose addresses are known, and at most one link is
     * sent per `LOGIN_LINK_RESEND_COOLDOWN_SECONDS`. `returnTo` is the page the
     * sign-in continues to.
     */
    requestLoginLink(emailAddress: string, returnTo: string): Promise<void> {
      return signIn.askForLink(emailAddress, resolveReturnTo(returnTo));
    },

    /**
     * Opens the link of a mail. Once it signed the person in, `returnTo` is the
     * path the sign-in continues to. It is checked again: it was away in between.
     */
    async loginWithLink(
      secret: string,
      confirmed = false,
    ): Promise<LinkOutcome> {
      const outcome = await signIn.openLink(secret, confirmed);
      if (outcome.step === "confirm") return outcome;
      return { ...outcome, returnTo: resolveReturnTo(outcome.returnTo) };
    },

    /** Whether somebody is signed in. */
    async me(): Promise<boolean> {
      const session = await signIn.read();
      store.getState().applySession(session);
      return session !== null;
    },

    /**
     * The second read of a session check: the person, unless this page already
     * read them for the session. A refusal of the session propagates, and the check
     * signs the person out. Any other failure never keeps a page from opening: what
     * is known stays in effect.
     */
    async ensureFreshPerson(): Promise<void> {
      if (store.getState().confirmed) return;
      try {
        await admin.fetchPerson();
      } catch (fault) {
        if (isRefusal(fault)) throw fault;
      }
    },

    /**
     * Ends the session. One that the engine does not take any more has ended
     * already. When nobody answers, the person is still signed in, and hears so.
     */
    async logout(): Promise<void> {
      try {
        await signIn.signOut();
      } catch (fault) {
        if (!isRefusal(fault)) throw fault;
      }
      store.getState().clearSession();
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
