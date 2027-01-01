import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { createDomainsStore } from "./domains-store.ts";
import type { Domains, OwnDomain, OwnDomains, Site } from "./domains.ts";

const NO_ANSWER = new DataFault({ code: "unavailable", kind: "no-answer" });
const REFUSED = new DataFault({ code: "unauthenticated", kind: "refused" });
const SAID_NO = new DataFault({
  code: "sample.refused",
  kind: "said-no",
  text: "The server said no.",
});
const NOT_FOUND = new DataFault({
  code: "tenancy.domain_not_found",
  kind: "said-no",
});

const SHOP = "shop.example.com";
const WWW = "www.example.com";
const ADMIN = "admin.example.com";
const NEW = "new.example.com";

const OUR_ADDRESS = "https://sample-store.example.net";
const AT_SHOP: Site = { address: `https://${SHOP}`, published: true };
const AT_OURS: Site = { address: OUR_ADDRESS, published: true };

/** A domain for the dashboard that is live, but for what `changes` says. */
function domainOf(name: string, changes: Partial<OwnDomain> = {}): OwnDomain {
  return {
    id: `domain-${name}`,
    name,
    use: "dashboard",
    proof: "proved",
    found: "entry",
    lookedAt: null,
    endsAt: null,
    entry: { value: "forgecart-shop=sample-1", places: [`_forgecart.${name}`] },
    host: { state: "live", faultCode: null, target: "names.example.net" },
    ...changes,
  };
}

/** An answer with these domains, each of them as in `domainOf` where only its name is given. */
function listOf(
  names: (string | OwnDomain)[],
  site: Site | null = AT_OURS,
): OwnDomains {
  return {
    names: names.map((each) =>
      typeof each === "string" ? domainOf(each) : each,
    ),
    site,
    dashboardAddress: "https://d-sample.example.net",
  };
}

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

/** One call that waits until the test answers it. */
interface Call {
  /** The maker that was asked, counted from 1, and what it was asked. */
  readonly words: string;
  readonly signal?: AbortSignal;
  answer(answer?: OwnDomains | OwnDomain): Promise<void>;
  fail(fault: DataFault): Promise<void>;
}

/** A store whose calls the test answers one by one. */
function pageOf() {
  const calls: Call[] = [];
  let makers = 0;

  function source(): Domains {
    makers += 1;
    const maker = makers;
    function ask<Answer>(words: string, signal?: AbortSignal): Promise<Answer> {
      const { promise, resolve, reject } = Promise.withResolvers<Answer>();
      calls.push({
        words: `${maker} ${words}`,
        signal,
        answer(answer) {
          resolve(answer as Answer);
          return settled();
        },
        fail(fault) {
          reject(fault);
          return settled();
        },
      });
      return promise;
    }
    return {
      read: ({ signal, byItself }) =>
        ask(byItself ? "read by itself" : "read", signal),
      enter: (name, use) => ask(`enter ${name} ${use}`),
      takeBack: (name) => ask(`take back ${name}`),
    };
  }

  const { getState: now } = createDomainsStore(source);
  return {
    now,
    calls,
    makers: () => makers,
    asked: () => calls.map(({ words }) => words),
    names: () => now().domains?.names.map(({ name }) => name),
    last: () => calls[calls.length - 1],
  };
}

/** The same with a list that was read. */
async function readyPageOf(...list: Parameters<typeof listOf>) {
  const page = pageOf();
  const end = page.now().connect();
  await page.last().answer(listOf(...list));
  assert.equal(page.now().phase, "ready");
  return { ...page, end };
}

/** Writes down how a promise ends: `over`, or its fault. */
function endOf(promise: Promise<void>) {
  const end: { as: unknown } = { as: "open" };
  promise.then(
    () => (end.as = "over"),
    (fault: unknown) => (end.as = fault),
  );
  return end;
}

test("ODPG-0006 opening reads once, a first reading that fails gives its fault, and trying again loads with a new maker", async () => {
  const { now, calls, makers, asked, names, last } = pageOf();
  assert.equal(now().phase, "loading");
  assert.equal(makers(), 0);
  now().connect();
  assert.deepEqual(asked(), ["1 read"]);
  assert.equal(now().phase, "loading");
  assert.equal(now().domains, null);
  await last().answer(listOf([WWW, ADMIN, SHOP]));
  assert.equal(now().phase, "ready");
  assert.deepEqual(names(), [WWW, ADMIN, SHOP]);
  assert.equal(now().fault, null);
  assert.equal(calls.length, 1);

  const failing = pageOf();
  failing.now().connect();
  await failing.last().fail(NO_ANSWER);
  assert.equal(failing.now().phase, "error");
  assert.equal(failing.now().fault, NO_ANSWER);
  failing.now().askAgain(false);
  assert.equal(failing.calls.length, 1);
  failing.now().reload();
  assert.equal(failing.now().phase, "loading");
  assert.equal(failing.now().fault, null);
  assert.deepEqual(failing.asked(), ["1 read", "2 read"]);
  await failing.last().answer(listOf([SHOP]));
  assert.equal(failing.now().phase, "ready");
  // With a list there it empties that first.
  failing.now().reload();
  assert.equal(failing.now().phase, "loading");
  assert.equal(failing.now().domains, null);
  assert.equal(failing.makers(), 3);

  const { getState: alone } = createDomainsStore(null);
  const unavailable = { code: "unavailable", kind: "no-answer" };
  for (const begin of [alone().connect, alone().reload]) {
    begin();
    assert.equal(alone().phase, "error");
    assert.deepEqual(alone().fault, NO_ANSWER);
  }
  await assert.rejects(alone().enter(NEW, "storefront"), unavailable);
  await assert.rejects(alone().lookAgain(NEW), unavailable);
  await assert.rejects(alone().takeBack(NEW), unavailable);
});

test("ODPG-0007 a later reading that fails leaves the list as it was, and one whose session is refused ends the asking", async () => {
  const { now, calls, asked, last } = await readyPageOf([
    SHOP,
    domainOf(WWW, { proof: "waiting" }),
  ]);
  for (const byItself of [true, false]) {
    const before = now().domains;
    now().askAgain(byItself);
    assert.equal(now().phase, "ready");
    await last().fail(NO_ANSWER);
    assert.equal(now().phase, "ready");
    assert.equal(now().domains, before);
    assert.equal(now().fault, null);
  }
  void now().enter(NEW, "storefront");
  await last().answer(domainOf(NEW));
  const before = now().domains;
  assert.deepEqual(asked(), [
    "1 read",
    "1 read by itself",
    "1 read",
    `1 enter ${NEW} storefront`,
    "1 read by itself",
  ]);
  await last().fail(NO_ANSWER);
  assert.equal(now().domains, before);
  assert.equal(now().fault, null);

  assert.equal(now().moving, true);
  void now().enter(NEW, "storefront");
  const write = last();
  now().askAgain(true);
  await last().fail(REFUSED);
  assert.equal(now().phase, "error");
  assert.equal(now().fault, REFUSED);
  assert.equal(now().moving, false);
  const count = calls.length;
  now().askAgain(true);
  now().askAgain(false);
  // Nor does a write that was on its way read the list again.
  await write.answer(domainOf(NEW));
  assert.equal(calls.length, count);
  assert.equal(now().fault, REFUSED);
});

test("ODPG-0008 the answer of a reading that was overtaken by another one or by a write changes nothing", async () => {
  const { now, calls, names, last } = await readyPageOf([SHOP, WWW]);
  now().askAgain(true);
  const first = last();
  now().askAgain(true);
  assert.equal(first.signal?.aborted, true);
  await last().answer(listOf([WWW]));
  await first.answer(listOf([SHOP]));
  assert.deepEqual(names(), [WWW]);

  now().askAgain(true);
  const beforeTaking = last();
  void now().takeBack(WWW);
  assert.equal(beforeTaking.signal?.aborted, false);
  await last().answer();
  assert.equal(beforeTaking.signal?.aborted, true);
  await beforeTaking.answer(listOf([WWW]));
  assert.deepEqual(names(), []);

  now().askAgain(true);
  const beforeEntering = last();
  void now().enter(NEW, "storefront");
  await last().answer(domainOf(NEW));
  await beforeEntering.answer(listOf([]));
  assert.deepEqual(names(), [NEW]);
  // A reading that is refused after it was overtaken says nothing either.
  now().askAgain(true);
  const late = last();
  now().askAgain(true);
  await late.fail(REFUSED);
  assert.equal(now().phase, "ready");

  // The first reading can be overtaken as well: the one behind the write gives the list then.
  now().reload();
  const opening = last();
  const count = calls.length;
  void now().enter(NEW, "storefront");
  await calls[count].answer(domainOf(NEW));
  await opening.answer(listOf([SHOP]));
  assert.equal(now().phase, "loading");
  assert.equal(now().domains, null);
  await last().answer(listOf([SHOP, NEW]));
  assert.equal(now().phase, "ready");
  assert.deepEqual(names(), [SHOP, NEW]);
});

test("ODPG-0009 a name that is entered stands in the list from the answer on, once, and a refusal leaves the list", async () => {
  const { now, calls, asked, names, last } = await readyPageOf([SHOP]);
  const end = endOf(now().enter(NEW, "storefront"));
  await settled();
  assert.equal(end.as, "open");
  assert.deepEqual(names(), [SHOP]);
  await last().answer(domainOf(NEW, { proof: "waiting", use: "storefront" }));
  assert.equal(end.as, "over");
  assert.deepEqual(names(), [SHOP, NEW]);
  assert.deepEqual(asked(), [
    "1 read",
    `1 enter ${NEW} storefront`,
    "1 read by itself",
  ]);

  void now().enter(SHOP, "dashboard");
  await last().answer(domainOf(SHOP, { found: "nothing" }));
  assert.deepEqual(names(), [SHOP, NEW]);
  assert.equal(now().domains?.names[0].found, "nothing");

  void now().lookAgain(NEW);
  assert.equal(last().words, `1 enter ${NEW} storefront`);
  await last().answer(domainOf(NEW, { use: "storefront" }));
  void now().lookAgain(SHOP);
  assert.equal(last().words, `1 enter ${SHOP} dashboard`);
  await last().answer(domainOf(SHOP));
  const count = calls.length;
  await now().lookAgain("other.example.com");
  assert.equal(calls.length, count);

  const before = now().domains;
  for (const ask of [
    () => now().enter(WWW, "storefront"),
    () => now().lookAgain(SHOP),
  ]) {
    const refused = endOf(ask());
    await last().fail(SAID_NO);
    assert.equal(refused.as, SAID_NO);
    assert.equal(now().domains, before);
    assert.equal(now().phase, "ready");
  }
  // A write that was refused reads nothing.
  assert.equal(calls.length, count + 2);
});

test("ODPG-0010 a name that is taken back leaves the list, and the site is not said to stand there any more", async () => {
  const { now, asked, names, last } = await readyPageOf(
    [SHOP, WWW, ADMIN],
    AT_SHOP,
  );
  const refused = endOf(now().takeBack(SHOP));
  await last().fail(SAID_NO);
  assert.equal(refused.as, SAID_NO);
  assert.deepEqual(names(), [SHOP, WWW, ADMIN]);
  assert.deepEqual(now().domains?.site, AT_SHOP);

  // The site does not stand at this one.
  const gone = endOf(now().takeBack(ADMIN));
  await last().fail(NOT_FOUND);
  assert.equal(gone.as, "over");
  assert.deepEqual(names(), [SHOP, WWW]);
  assert.deepEqual(now().domains?.site, AT_SHOP);

  const end = endOf(now().takeBack(SHOP));
  await settled();
  assert.equal(end.as, "open");
  assert.deepEqual(names(), [SHOP, WWW]);
  await last().answer();
  assert.equal(end.as, "over");
  assert.deepEqual(names(), [WWW]);
  assert.equal(now().domains?.site, null);
  assert.equal(asked().at(-1), "1 read by itself");
  await last().answer(listOf([WWW], AT_SHOP));
  assert.equal(now().domains?.site, null);
  // A reading without the site does not say that it has moved.
  for (const site of [null, { address: null, published: true }, AT_SHOP]) {
    now().askAgain(true);
    await last().answer(listOf([WWW], site));
    assert.equal(now().domains?.site?.address ?? null, null);
  }
  now().askAgain(true);
  await last().answer(listOf([WWW], AT_OURS));
  assert.deepEqual(now().domains?.site, AT_OURS);
  // From then on the old address counts like every other.
  now().askAgain(true);
  await last().answer(listOf([WWW], AT_SHOP));
  assert.deepEqual(now().domains?.site, AT_SHOP);
});

test("the site is said to stand at a name that was taken back once that is entered again", async () => {
  const { now, last } = await readyPageOf([SHOP], AT_SHOP);
  void now().takeBack(SHOP);
  await last().answer();
  await last().answer(listOf([], AT_SHOP));
  assert.equal(now().domains?.site, null);
  void now().enter(SHOP, "storefront");
  await last().answer(domainOf(SHOP));
  await last().answer(listOf([SHOP], AT_SHOP));
  assert.deepEqual(now().domains?.site, AT_SHOP);
});

test("the site has left a name that was taken back while the list was loading anew, and for the next shop it may stand there", async () => {
  const { now, last, end } = await readyPageOf([SHOP], AT_SHOP);
  void now().takeBack(SHOP);
  const write = last();
  now().reload();
  await write.answer();
  await last().answer(listOf([], AT_SHOP));
  assert.equal(now().phase, "ready");
  assert.equal(now().domains?.site, null);

  end();
  now().connect();
  await last().answer(listOf([], AT_SHOP));
  assert.deepEqual(now().domains?.site, AT_SHOP);
});

test("ODPG-0011 a list says that something moves while a name is not live or waits for the first publish", async () => {
  const unpublished: Site = { ...AT_SHOP, published: false };
  const shop = domainOf(SHOP, { use: "storefront" });
  const { now, last } = await readyPageOf([ADMIN]);
  for (const [moving, ...list] of [
    [false, [ADMIN, shop], AT_SHOP],
    [true, [ADMIN, domainOf(WWW, { proof: "waiting" })]],
    [true, [ADMIN, domainOf(WWW, { proof: "taken" })]],
    [true, [ADMIN, shop], unpublished],
    [false, []],
    [false, [ADMIN]],
  ] as [boolean, ...Parameters<typeof listOf>][]) {
    now().askAgain(true);
    await last().answer(listOf(...list));
    assert.equal(now().moving, moving);
  }

  void now().enter(NEW, "dashboard");
  await last().answer(domainOf(NEW, { proof: "waiting" }));
  assert.equal(now().moving, true);
  now().reload();
  assert.equal(now().phase, "loading");
  assert.equal(now().moving, false);
  await last().fail(NO_ANSWER);
  assert.equal(now().phase, "error");
  assert.equal(now().moving, false);
});

test("ODPG-0012 when another shop is opened the names of the one before are gone at once, and a late answer for it changes nothing", async () => {
  const { now, calls, makers, asked, names, last, end } = await readyPageOf([
    SHOP,
  ]);
  const write = endOf(now().enter(NEW, "storefront"));
  const lateWrite = last();
  now().askAgain(true);
  const lateReading = last();
  end();
  assert.equal(lateReading.signal?.aborted, true);
  now().connect();
  assert.equal(now().domains, null);
  assert.equal(now().phase, "loading");
  assert.equal(makers(), 2);

  await lateReading.answer(listOf([SHOP]));
  assert.equal(now().domains, null);
  await last().answer(listOf([WWW]));
  await lateWrite.answer(domainOf(NEW));
  assert.equal(write.as, "over");
  assert.deepEqual(names(), [WWW]);
  assert.deepEqual(asked().slice(3), ["2 read"]);

  // The end of a connection that is over already ends no other one.
  end();
  now().askAgain(true);
  assert.equal(calls.length, 5);
  await last().answer(listOf([WWW, ADMIN]));
  assert.deepEqual(names(), [WWW, ADMIN]);
  assert.equal(makers(), 2);
});

test("once nobody listens any more nothing is asked and no answer changes the list", async () => {
  const { now, calls, names, last, end } = await readyPageOf([SHOP]);
  void now().takeBack(SHOP);
  end();
  await last().answer();
  assert.deepEqual(names(), [SHOP]);
  now().askAgain(false);
  now().reload();
  assert.equal(calls.length, 2);
});
