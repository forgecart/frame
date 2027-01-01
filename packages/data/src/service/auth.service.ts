import type { SignIn } from "../person/person.ts";
import { SessionCheckOutcome } from "../type/auth.types.ts";
import { classifySessionCheckFailure } from "../util/session-check.util.ts";
import type { AdminService } from "./admin.service.ts";
import type { AuthStore } from "./auth-store.service.ts";
import { signOutAddress } from "./session-check.service.ts";

const isRefusal = (fault: unknown) =>
  classifySessionCheckFailure(fault) === SessionCheckOutcome.REFUSED;

export function createAuthService(
  signIn: SignIn,
  admin: AdminService,
  store: AuthStore,
  goTo: (address: string) => void,
) {
  return {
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
     * Forgets the person at once and leads to the program in front of the
     * dashboard, which ends the sign-in. The engine is asked nothing.
     */
    logout(): void {
      store.getState().clearSession();
      goTo(signOutAddress());
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
