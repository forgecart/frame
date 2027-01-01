import type { SignIn } from "../person/person.ts";
import { SessionCheckOutcome } from "../type/auth.types.ts";
import { classifySessionCheckFailure } from "../util/session-check.util.ts";
import type { AdminService } from "./admin.service.ts";
import type { AuthStore } from "./auth-store.service.ts";
import type { ChannelService } from "./channel.service.ts";
import { signOutAddress } from "./session-check.service.ts";

const isRefusal = (fault: unknown) =>
  classifySessionCheckFailure(fault) === SessionCheckOutcome.REFUSED;

export function createAuthService(
  signIn: SignIn,
  admin: AdminService,
  channel: ChannelService,
  store: AuthStore,
  goTo: (address: string) => void,
) {
  /** Forgets the person, their shops and rights, and the name that this browser kept. */
  function forget(): void {
    store.getState().clearSession();
    channel.forget();
  }

  return {
    forget,

    /** Whether somebody is signed in. */
    async me(): Promise<boolean> {
      const session = await signIn.read();
      store.getState().applySession(session);
      return session !== null;
    },

    /**
     * The second read of a session check: the person, the shops and the rights
     * side by side, each unless this page already read it for the session. It waits
     * for all of them, and what came is taken over. A refusal of the session in any
     * of them propagates, and the check signs the person out. Any other failure never
     * keeps a page from opening: what is known stays in effect, and the next check
     * reads what is still missing.
     */
    async ensureFreshPerson(): Promise<void> {
      const { shops, rights } = channel.store.getState();
      const reads = await Promise.allSettled([
        store.getState().confirmed || admin.fetchPerson(),
        shops ?? channel.fetchList(),
        rights ?? channel.fetchRights(),
      ]);
      for (const read of reads)
        if (read.status === "rejected" && isRefusal(read.reason))
          throw read.reason;
    },

    /**
     * Forgets the person and their shop at once and leads to the program in front of
     * the dashboard, which ends the sign-in. The engine is asked nothing.
     */
    logout(): void {
      forget();
      goTo(signOutAddress());
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
