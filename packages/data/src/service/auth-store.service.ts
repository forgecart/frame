import { createStore, type StoreApi } from "zustand/vanilla";

import type { Person, Session } from "../person/person.ts";
import type { AuthState } from "../type/auth.types.ts";

interface AuthStoreState extends AuthState {
  /**
   * Whether the person was read since the page was loaded and since the session was
   * last cleared. It is held in memory and never kept: what a page that is loaded
   * anew knows was confirmed by its own read.
   */
  readonly confirmed: boolean;
  applySession(session: Session | null): void;
  /** Takes over the person as just read, and with that confirms them. */
  applyPerson(person: Person): void;
  /** Drops the session, its person and their confirmation, so that the next session reads its own. */
  clearSession(): void;
}

/** What is known of the person who is signed in, for one page or one request. Nothing of it is written down in the browser. */
export function createAuthStore(
  { session, person }: AuthState = { session: null, person: null },
): StoreApi<AuthStoreState> {
  return createStore<AuthStoreState>()((set) => ({
    session,
    person,
    confirmed: person !== null,
    applySession: (read) => set({ session: read }),
    applyPerson: (read) => set({ person: read, confirmed: true }),
    clearSession: () => set({ session: null, person: null, confirmed: false }),
  }));
}
export type AuthStore = ReturnType<typeof createAuthStore>;
