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

/** The way to an answer of the made-up engine, with the fault that `state` has. */
export function sampleAnswers(state: SampleState) {
  async function reach(): Promise<void> {
    await moment();
    if (state === "no-answer")
      throw new DataFault({ code: "unavailable", kind: "no-answer" });
  }
  async function reachSignedIn(): Promise<void> {
    await reach();
    if (state === "signed-out" || state === "refused")
      throw new DataFault({ code: "unauthenticated", kind: "refused" });
  }
  return { reach, reachSignedIn };
}

/** Made-up people who are signed in, or not, as `state` says. */
export function samplePerson(
  state: SampleState,
): Pick<Data, "signIn" | "people"> {
  const { reach, reachSignedIn } = sampleAnswers(state);
  const person = state === "second-person" ? SECOND : FIRST;

  return {
    signIn: {
      async read() {
        if (state === "signed-out") {
          await reach();
          return null;
        }
        await reachSignedIn();
        return {
          id: `session-${person.id}`,
          emailAddress: person.emailAddress,
        };
      },
    },
    people: {
      async read() {
        await reachSignedIn();
        return person;
      },
    },
  };
}
