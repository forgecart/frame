import type { Data } from "../data.ts";
import { createAdminService } from "../service/admin.service.ts";
import { createAuthStore } from "../service/auth-store.service.ts";
import { createAuthService } from "../service/auth.service.ts";
import { createSessionCheck } from "../service/session-check.service.ts";
import type { AuthState } from "../type/auth.types.ts";

/** What the server read before it drew a page. */
export interface ReadOnServer extends AuthState {
  /** Nobody answered whether the session still holds. */
  readonly unconfirmed: boolean;
}

/** All that knows of the person who is signed in, made for one page or for one request and never for more. */
export function personServices(
  data: Data,
  goTo: (address: string) => void,
  read?: ReadOnServer,
) {
  const store = createAuthStore(read);
  const admin = createAdminService(data.people, store);
  const auth = createAuthService(data.signIn, admin, store, goTo);
  const sessionCheck = createSessionCheck(auth, goTo, read?.unconfirmed);
  return { store, admin, auth, sessionCheck };
}
export type PersonServices = ReturnType<typeof personServices>;
