import type { Data } from "../data.ts";
import { DataFault } from "../fault.ts";
import type { SampleState } from "../sample-data.ts";
import type { Person } from "./person.ts";

const FIRST: Person = {
  id: "person-1",
  firstName: "Mira",
  lastName: "Sample",
  emailAddress: "mira@shop.example",
};

const SECOND: Person = {
  id: "person-2",
  firstName: "Joon",
  lastName: "Example",
  emailAddress: "joon@shop.example",
};

/** An answer takes a moment, as the engine's does. */
const moment = () => new Promise<void>((over) => setTimeout(over));

/**
 * Made-up people who sign in, change their name and sign out. No mail is sent:
 * what a link carries here is the page that was wanted, and any text opens it.
 * `keep` hears of the state after somebody signed in or out.
 */
export function samplePerson(
  state: SampleState,
  keep: (state: SampleState) => void,
): Pick<Data, "signIn" | "people"> {
  let now = state;
  let person = state === "second-person" ? SECOND : FIRST;
  /** The page wanted by whoever asked for a link here. */
  let wanted: string | undefined;

  async function reach(): Promise<void> {
    await moment();
    if (now === "no-answer")
      throw new DataFault({ code: "unavailable", kind: "no-answer" });
  }
  async function reachSignedIn(): Promise<void> {
    await reach();
    if (now === "signed-out" || now === "refused")
      throw new DataFault({ code: "unauthenticated", kind: "refused" });
  }
  function become(next: SampleState): void {
    now = next;
    keep(next);
  }

  return {
    signIn: {
      async askForLink(_address, returnTo) {
        await reach();
        wanted = returnTo;
      },
      async openLink(secret, confirmed) {
        await reach();
        if (wanted === undefined && !confirmed)
          return { step: "confirm", address: person.emailAddress };
        become("signed-in");
        return { step: "signed-in", returnTo: wanted ?? secret };
      },
      async read() {
        if (now === "signed-out") {
          await reach();
          return null;
        }
        await reachSignedIn();
        return {
          id: `session-${person.id}`,
          emailAddress: person.emailAddress,
        };
      },
      async signOut() {
        await reach();
        become("signed-out");
      },
    },
    people: {
      async read() {
        await reachSignedIn();
        return person;
      },
      async rename({ firstName, lastName }) {
        await reachSignedIn();
        person = { ...person, firstName, lastName };
        return person;
      },
    },
  };
}
