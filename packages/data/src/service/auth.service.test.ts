import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { personServices } from "../person/person-services.ts";
import type { Person } from "../person/person.ts";
import { sampleData, type SampleState } from "../sample-data.ts";
import { isRefusedSignedOut } from "./sdk-client.service.ts";

/** The services of one page, and how often its person was read. */
function pageOf(state: SampleState) {
  const data = sampleData(state);
  let reads = 0;
  const services = personServices(
    {
      ...data,
      people: {
        ...data.people,
        read() {
          reads += 1;
          return data.people.read();
        },
      },
    },
    () => {},
  );
  return { ...services, reads: () => reads };
}

test("DFND-0084 who is signed in is read once for a page that is loaded and again after signing out", async () => {
  const { auth, store, reads } = pageOf("signed-in");
  await auth.ensureFreshPerson();
  await auth.ensureFreshPerson();
  assert.equal(reads(), 1);
  assert.equal(store.getState().person?.firstName, "Mira");

  auth.logout();
  const { session, person } = store.getState();
  assert.deepEqual({ session, person }, { session: null, person: null });
  await auth.ensureFreshPerson();
  assert.equal(reads(), 2);
  assert.equal(store.getState().person?.firstName, "Mira");
});

test("a page that got the person from the server does not read them again", async () => {
  const data = sampleData("signed-in");
  const person: Person = await data.people.read();
  const { auth, store } = personServices(
    { ...data, people: { ...data.people, read: () => assert.fail("read") } },
    () => {},
    { session: null, person, unconfirmed: false },
  );
  await auth.ensureFreshPerson();
  assert.equal(store.getState().person, person);
});

test("DFND-0223 signing out forgets the person and leads to the program in front, also while the engine does not answer, and asks the engine nothing", async () => {
  const signedIn = sampleData("signed-in");
  const read = {
    session: await signedIn.signIn.read(),
    person: await signedIn.people.read(),
    unconfirmed: false,
  };
  for (const state of ["signed-in", "no-answer"] as const) {
    const data = sampleData(state);
    const steps: unknown[] = [];
    const { auth, store } = personServices(
      {
        signIn: {
          read() {
            steps.push("the session is read");
            return data.signIn.read();
          },
        },
        people: {
          read() {
            steps.push("the person is read");
            return data.people.read();
          },
        },
      },
      (address) => {
        const { session, person } = store.getState();
        steps.push({ address, session, person });
      },
      read,
    );
    assert.equal(store.getState().person, read.person);
    auth.logout();
    assert.deepEqual(
      steps,
      [{ address: "/_forgecart/sign-out", session: null, person: null }],
      state,
    );
  }
});

test("a refusal is no news to somebody who is not signed in", () => {
  const refused = new DataFault({ code: "unauthenticated", kind: "refused" });
  const session = { id: "session-1", emailAddress: "mira@shop.example" };
  assert.equal(isRefusedSignedOut(refused, null), true);
  assert.equal(isRefusedSignedOut(refused, session), false);
  const other = new DataFault({ code: "internal", kind: "said-no" });
  assert.equal(isRefusedSignedOut(other, null), false);
});
