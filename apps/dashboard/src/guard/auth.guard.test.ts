import assert from "node:assert/strict";
import { test } from "node:test";

import type { Data } from "@frame/data/data.ts";
import { DataFault } from "@frame/data/fault.ts";
import { sampleData } from "@frame/data/sample-data.ts";

import { mayOpen } from "./auth.guard.ts";

const signedIn = sampleData("signed-in");
const PRODUCTS = "/dashboard/products";
const LOGIN = "/_forgecart/sign-in?return=%2Fdashboard%2Fproducts";

/** The two reads of a check, each once with this fault: of the session, and of what the session opens. */
function failingWith(fault: unknown): Data[] {
  const read = () => Promise.reject(fault);
  return [
    { ...signedIn, signIn: { ...signedIn.signIn, read } },
    { ...signedIn, people: { ...signedIn.people, read } },
  ];
}

/** The page opens in both cases, and the person counts as signed in: nothing leads them away. */
async function staysOpen(fault: unknown) {
  const [session, person] = failingWith(fault);
  assert.deepEqual(await mayOpen(session, PRODUCTS), {
    open: true,
    read: { session: null, person: null, unconfirmed: true },
  });
  assert.deepEqual(await mayOpen(person, PRODUCTS), {
    open: true,
    read: {
      session: await signedIn.signIn.read(),
      person: null,
      unconfirmed: false,
    },
  });
}

async function leadsToSignIn(fault: unknown) {
  for (const data of failingWith(fault))
    assert.deepEqual(await mayOpen(data, PRODUCTS), { goTo: LOGIN });
}

test("whoever is signed in gets the page, with what was read on the way", async () => {
  assert.deepEqual(await mayOpen(signedIn, PRODUCTS), {
    open: true,
    read: {
      session: await signedIn.signIn.read(),
      person: await signedIn.people.read(),
      unconfirmed: false,
    },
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

test("DFND-0083 a session that has ended is refused like one that never was", async () => {
  await leadsToSignIn(
    new DataFault({ code: "unauthenticated", kind: "refused" }),
  );
  assert.deepEqual(await mayOpen(sampleData("signed-out"), PRODUCTS), {
    goTo: LOGIN,
  });
});
