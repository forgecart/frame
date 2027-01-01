import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { personServices } from "../person/person-services.ts";
import type { Person } from "../person/person.ts";
import { sampleData, type SampleState } from "../sample-data.ts";
import { openShopOf } from "./channel.service.ts";
import { COVERS_ALL } from "./permission.service.ts";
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

test("a page that got the person and the shop from the server does not read them again, also when the list is empty", async () => {
  const data = sampleData("signed-in");
  const person: Person = await data.people.read();
  const read = () => assert.fail("read");
  for (const shops of [await data.shops.list(), []]) {
    const { auth, store, channel } = personServices(
      {
        ...data,
        people: { ...data.people, read },
        shops: { ...data.shops, list: read, rights: read },
      },
      () => {},
      { session: null, person, shops, rights: [], unconfirmed: false },
    );
    await auth.ensureFreshPerson();
    assert.equal(store.getState().person, person);
    assert.equal(channel.store.getState().shops, shops);
  }
});

test("what failed in a check is read again at the next one, and nothing else", async () => {
  const data = sampleData("signed-in");
  const asked: string[] = [];
  const failing = new Set(["list"]);
  /** The call `name` of the sample, which fails as long as `failing` names it. */
  function counted<T>(name: string, call: () => Promise<T>) {
    return () => {
      asked.push(name);
      if (!failing.has(name)) return call();
      const code = "unavailable";
      return Promise.reject(new DataFault({ code, kind: "no-answer" }));
    };
  }
  const { auth, store, channel } = personServices(
    {
      ...data,
      people: { read: counted("person", data.people.read) },
      shops: {
        ...data.shops,
        list: counted("list", data.shops.list),
        rights: counted("rights", data.shops.rights),
      },
    },
    () => {},
  );
  /** What one check asks for. */
  async function check() {
    asked.length = 0;
    await auth.ensureFreshPerson();
    return [...asked];
  }

  assert.deepEqual(await check(), ["person", "list", "rights"]);
  assert.equal(store.getState().person?.firstName, "Mira");
  assert.deepEqual(channel.store.getState().rights, [COVERS_ALL]);
  assert.deepEqual(await check(), ["list"]);
  failing.clear();
  assert.deepEqual(await check(), ["list"]);
  assert.equal(openShopOf(channel.store.getState())?.id, "shop-1");
  assert.deepEqual(await check(), []);
});

test("a refusal counts also when another read of the check failed before it, and the check waits for all of them", async () => {
  const data = sampleData("signed-in");
  const rights = Promise.withResolvers<readonly string[]>();
  const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });
  const refused = new DataFault({ code: "unauthenticated", kind: "refused" });
  const { auth } = personServices(
    {
      ...data,
      people: { read: () => Promise.reject(noAnswer) },
      shops: {
        ...data.shops,
        list: () => Promise.reject(refused),
        rights: () => rights.promise,
      },
    },
    () => {},
  );
  let over = false;
  const check = auth.ensureFreshPerson().finally(() => {
    over = true;
  });
  const refusal = assert.rejects(check, refused);
  await new Promise((later) => setTimeout(later));
  assert.equal(over, false);
  rights.resolve([]);
  await refusal;
});

test("DFND-0223 signing out forgets the person and leads to the program in front, also while the engine does not answer, and asks the engine nothing", async () => {
  const signedIn = sampleData("signed-in");
  const read = {
    session: await signedIn.signIn.read(),
    person: await signedIn.people.read(),
    shops: await signedIn.shops.list(),
    rights: await signedIn.shops.rights(),
    unconfirmed: false,
  };
  for (const state of ["signed-in", "no-answer"] as const) {
    const data = sampleData(state);
    const steps: unknown[] = [];
    const kept = new Map<string, string>();
    const { auth, store, channel } = personServices(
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
        shops: {
          list: () => assert.fail("the shops are read"),
          rename: () => assert.fail("the shop is renamed"),
          rights: () => assert.fail("the rights are read"),
        },
      },
      (address) => {
        const { session, person } = store.getState();
        const { shops, rights } = channel.store.getState();
        steps.push({
          address,
          session,
          person,
          shops,
          rights,
          kept: kept.size,
        });
      },
      read,
      {
        getItem: (key) => kept.get(key) ?? null,
        setItem: (key, value) => void kept.set(key, value),
        removeItem: (key) => void kept.delete(key),
      },
    );
    channel.recallStoreName();
    assert.equal(store.getState().person, read.person);
    assert.equal(kept.size, 1);
    auth.logout();
    assert.deepEqual(
      steps,
      [
        {
          address: "/_forgecart/sign-out",
          session: null,
          person: null,
          shops: null,
          rights: null,
          kept: 0,
        },
      ],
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
