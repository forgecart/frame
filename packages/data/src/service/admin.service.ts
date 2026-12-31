import type { People, Person } from "../person/person.ts";
import type { AuthStore } from "./auth-store.service.ts";

/** Reads and renames the person who is signed in. */
export function createAdminService(people: People, store: AuthStore) {
  return {
    async fetchPerson(): Promise<void> {
      store.getState().applyPerson(await people.read());
    },

    /**
     * Saves the names of the person who is signed in and takes the saved record
     * over at once, so that every place that shows the person has it.
     */
    async updateProfile(
      names: Pick<Person, "firstName" | "lastName">,
    ): Promise<void> {
      if (store.getState().person === null) return;
      store.getState().applyPerson(await people.rename(names));
    },
  };
}
export type AdminService = ReturnType<typeof createAdminService>;
