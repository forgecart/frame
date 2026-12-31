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

  await auth.logout();
  const { session, person } = store.getState();
  assert.deepEqual({ session, person }, { session: null, person: null });
  await assert.rejects(auth.ensureFreshPerson(), { kind: "refused" });
  assert.equal(reads(), 2);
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

test("signing out holds also when the session has ended already, and fails when nobody answers", async () => {
  const data = sampleData("signed-in");
  const signOutWith = (kind: "refused" | "no-answer") => {
    const services = personServices(
      {
        ...data,
        signIn: {
          ...data.signIn,
          signOut: () => Promise.reject(new DataFault({ code: "", kind })),
        },
      },
      () => {},
    );
    return services;
  };
  const ended = signOutWith("refused");
  await ended.auth.me();
  await ended.auth.logout();
  assert.equal(ended.store.getState().session, null);

  const alone = signOutWith("no-answer");
  await alone.auth.me();
  await assert.rejects(alone.auth.logout(), { kind: "no-answer" });
  assert.notEqual(alone.store.getState().session, null);
});

test("a new name stands in the store as soon as it is saved", async () => {
  const { admin, store } = pageOf("signed-in");
  await admin.fetchPerson();
  await admin.updateProfile({ firstName: "Mira", lastName: "Example" });
  assert.equal(store.getState().person?.lastName, "Example");
});

test("a refusal is no news to somebody who is not signed in", () => {
  const refused = new DataFault({ code: "unauthenticated", kind: "refused" });
  const session = { id: "session-1", emailAddress: "mira@shop.example" };
  assert.equal(isRefusedSignedOut(refused, null), true);
  assert.equal(isRefusedSignedOut(refused, session), false);
  const other = new DataFault({ code: "internal", kind: "said-no" });
  assert.equal(isRefusedSignedOut(other, null), false);
});
