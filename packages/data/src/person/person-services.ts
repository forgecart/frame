import type { Data } from "../data.ts";
import { createAdminService } from "../service/admin.service.ts";
import { createAuthStore } from "../service/auth-store.service.ts";
import { createAuthService } from "../service/auth.service.ts";
import {
  createChannelService,
  type ChannelRead,
  type NameStorage,
} from "../service/channel.service.ts";
import { createSessionCheck } from "../service/session-check.service.ts";
import type { AuthState } from "../type/auth.types.ts";

/** What the server read before it drew a page. */
export interface ReadOnServer extends AuthState, ChannelRead {
  /** Nobody answered whether the session still holds. */
  readonly unconfirmed: boolean;
}

/**
 * All that knows of the person who is signed in and of their shop, made for one page
 * or for one request and never for more. Only a page in a browser has a `storage`.
 */
export function personServices(
  data: Data,
  goTo: (address: string) => void,
  read?: ReadOnServer,
  storage?: NameStorage,
) {
  const store = createAuthStore(read);
  const admin = createAdminService(data.people, store);
  const channel = createChannelService(data.shops, read, storage);
  const auth = createAuthService(data.signIn, admin, channel, store, goTo);
  const sessionCheck = createSessionCheck(auth, goTo, read?.unconfirmed);
  return { store, admin, channel, auth, sessionCheck };
}
export type PersonServices = ReturnType<typeof personServices>;
