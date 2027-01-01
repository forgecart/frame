import type { People } from "../person/person.ts";
import type { AuthStore } from "./auth-store.service.ts";

/** Reads the person who is signed in. */
export function createAdminService(people: People, store: AuthStore) {
  return {
    async fetchPerson(): Promise<void> {
      store.getState().applyPerson(await people.read());
    },
  };
}
export type AdminService = ReturnType<typeof createAdminService>;
