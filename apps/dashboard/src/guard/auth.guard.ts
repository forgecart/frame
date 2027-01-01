import type { Data } from "@frame/data/data.ts";
import {
  personServices,
  type ReadOnServer,
} from "@frame/data/person/person-services.ts";

/** A page may open, with what was read on the way, or the person has to go somewhere else first. */
export type MayOpen =
  | { readonly open: true; readonly read: ReadOnServer }
  | { readonly goTo: string };

/**
 * Whether a page may be drawn for whoever asks for it. It sends them to sign in ONLY
 * when nobody is signed in or the engine refuses the session. A check that gets no
 * verdict (an answer that came too late, a lost connection, a read that was given up)
 * keeps the session AND the page, and the page offers the check again. The way to
 * sign in carries `address`, the page they wanted, so the sign-in continues there.
 */
export async function mayOpen(data: Data, address: string): Promise<MayOpen> {
  let goTo = "";
  const { store, channel, sessionCheck } = personServices(data, (to) => {
    goTo = to;
  });
  if (!(await sessionCheck.getState().check(address))) return { goTo };
  const { session, person } = store.getState();
  const { shops, rights } = channel.store.getState();
  const { unconfirmed } = sessionCheck.getState();
  return { open: true, read: { session, person, shops, rights, unconfirmed } };
}
