import assert from "node:assert/strict";
import { test } from "node:test";

import type { Data } from "@frame/data/data.ts";
import { DataFault } from "@frame/data/fault.ts";
import { sampleData } from "@frame/data/sample-data.ts";

import { mayOpen } from "./auth.guard.ts";

const signedIn = sampleData("signed-in");
const PRODUCTS = "/dashboard/products";
const LOGIN = "/_forgecart/sign-in?return=%2Fdashboard%2Fproducts";

/** Each read of a check once with this fault, and that read alone: the session, and the three that the session opens. */
function failingWith(fault: unknown) {
  const read = () => Promise.reject(fault);
  return {
    session: { ...signedIn, signIn: { ...signedIn.signIn, read } },
    person: { ...signedIn, people: { ...signedIn.people, read } },
    list: { ...signedIn, shops: { ...signedIn.shops, list: read } },
    rights: { ...signedIn, shops: { ...signedIn.shops, rights: read } },
  } satisfies Record<string, Data>;
}

/** All that a check reads when nothing fails. */
async function wholeRead() {
  return {
    session: await signedIn.signIn.read(),
    person: await signedIn.people.read(),
    shops: await signedIn.shops.list(),
    rights: await signedIn.shops.rights(),
    unconfirmed: false,
  };
}

/** The page opens in both cases, and the person counts as signed in: nothing leads them away. */
async function staysOpen(fault: unknown) {
  const { session, person } = failingWith(fault);
  assert.deepEqual(await mayOpen(session, PRODUCTS), {
    open: true,
    read: {
      session: null,
      person: null,
      shops: null,
      rights: null,
      unconfirmed: true,
    },
  });
  assert.deepEqual(await mayOpen(person, PRODUCTS), {
    open: true,
    read: { ...(await wholeRead()), person: null },
  });
}

/** The page opens without the shops or without the rights, and with all else that was read. */
async function opensWithoutShop(fault: unknown) {
  const { list, rights } = failingWith(fault);
  const read = await wholeRead();
  assert.deepEqual(await mayOpen(list, PRODUCTS), {
    open: true,
    read: { ...read, shops: null },
  });
  assert.deepEqual(await mayOpen(rights, PRODUCTS), {
    open: true,
    read: { ...read, rights: null },
  });
}

async function leadsToSignIn(fault: unknown) {
  for (const [name, data] of Object.entries(failingWith(fault)))
    assert.deepEqual(await mayOpen(data, PRODUCTS), { goTo: LOGIN }, name);
}

test("whoever is signed in gets the page, with what was read on the way", async () => {
  assert.deepEqual(await mayOpen(signedIn, PRODUCTS), {
    open: true,
    read: await wholeRead(),
  });
});

test("DFND-0078 the person stays on the page and signed in when the page gave the read up itself", async () => {
  await staysOpen(new DOMException("The page is gone.", "AbortError"));
});

test("DFND-0079 the person stays on the page and signed in when the answer comes too late", async () => {
  await staysOpen(
    new DataFault({ code: "deadline_exceeded", kind: "no-answer" }),
  );
});

test("DFND-0080 the person stays on the page and signed in when the connection breaks in the middle of the read", async () => {
  await staysOpen(new TypeError("terminated"));
});

test("DFND-0081 a session that is refused, at the read of the session or of what it opens, leads to the page to sign in", async () => {
  await leadsToSignIn(
    new DataFault({ code: "permission_denied", kind: "refused" }),
  );
});

test("DFND-0107 the page opens when the connection breaks in that read", async () => {
  await opensWithoutShop(new TypeError("terminated"));
});

test("DFND-0108 the page opens when that read was given up", async () => {
  await opensWithoutShop(new DOMException("The page is gone.", "AbortError"));
});

test("DFND-0109 the page opens when that answer comes too late", async () => {
  await opensWithoutShop(
    new DataFault({ code: "deadline_exceeded", kind: "no-answer" }),
  );
});

test("DFND-0110 a session that is refused in that read leads to the page to sign in", async () => {
  const fault = new DataFault({ code: "permission_denied", kind: "refused" });
  const refuse = () => Promise.reject(fault);
  const shops = { list: refuse, rename: refuse, rights: refuse };
  assert.deepEqual(await mayOpen({ ...signedIn, shops }, PRODUCTS), {
    goTo: LOGIN,
  });
});

test("DFND-0111 the same for the read of the shops alone, while the person was read well", async () => {
  const { list } = failingWith(
    new DataFault({ code: "unauthenticated", kind: "refused" }),
  );
  let wellRead = false;
  const people = {
    async read() {
      const person = await signedIn.people.read();
      wellRead = true;
      return person;
    },
  };
  assert.deepEqual(await mayOpen({ ...list, people }, PRODUCTS), {
    goTo: LOGIN,
  });
  assert.equal(wellRead, true);
});

test("DFND-0112 a session that ended between the two reads leads to the page to sign in", async () => {
  let ended = false;
  const signIn = {
    async read() {
      const session = await signedIn.signIn.read();
      ended = true;
      return session;
    },
  };
  const list = async () => {
    if (ended)
      throw new DataFault({ code: "session_not_found", kind: "refused" });
    return signedIn.shops.list();
  };
  const data = { ...signedIn, signIn, shops: { ...signedIn.shops, list } };
  assert.deepEqual(await mayOpen(data, PRODUCTS), { goTo: LOGIN });
});

test("DFND-0083 a session that has ended is refused like one that never was", async () => {
  await leadsToSignIn(
    new DataFault({ code: "unauthenticated", kind: "refused" }),
  );
  assert.deepEqual(await mayOpen(sampleData("signed-out"), PRODUCTS), {
    goTo: LOGIN,
  });
});
