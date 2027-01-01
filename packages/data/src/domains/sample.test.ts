import assert from "node:assert/strict";
import { test } from "node:test";

import type { DataFault } from "../fault.ts";
import { sampleStateOf, type SampleState } from "../sample-data.ts";
import type { Domains } from "./domains.ts";
import { DOMAIN_STATES, sampleDomains } from "./sample.ts";
import { stepOf } from "./step.ts";

const OUR_ADDRESS = "https://sample-store.example.net";

function read(domains: Domains, signal = new AbortController().signal) {
  return domains.read({ signal, byItself: false });
}

/** Each domain in one line: its name, what it is for, its step and its note. */
async function linesOf(domains: Domains): Promise<string[]> {
  const { names, site } = await read(domains);
  return names.map((domain) => {
    const { step, note } = stepOf(domain, site, names);
    const words = [domain.name, domain.use, step, ...Object.values(note ?? {})];
    return words.join(" ");
  });
}

const SEVERAL = [
  "shop.example.com storefront live",
  "admin.example.com dashboard certifying",
  "www.example.com storefront waiting",
  "shop.example.org dashboard elsewhere",
  "team.example.org dashboard taken",
];

test("each state of the sample has the domains that its name says", async () => {
  /** The two that give no list are looked at below. */
  const table: Record<
    Exclude<
      (typeof DOMAIN_STATES)[number],
      "domains-failed" | "domains-silent"
    >,
    string[]
  > = {
    "domains-none": [],
    "domains-waiting": ["shop.example.com storefront waiting"],
    "domains-other-shop": ["shop.example.com storefront waiting other-shop"],
    "domains-no-answer": ["shop.example.com storefront waiting no-answer"],
    "domains-taken": ["shop.example.com storefront taken"],
    "domains-elsewhere": ["shop.example.com storefront elsewhere"],
    "domains-certifying": ["shop.example.com storefront certifying"],
    "domains-certificate-refused": [
      "shop.example.com storefront certifying certificate-refused",
    ],
    "domains-service-away": [
      "shop.example.com storefront certifying service-away",
    ],
    "domains-package-off": [
      "shop.example.com storefront certifying package-off",
    ],
    "domains-unknown-code": [
      "shop.example.com storefront certifying code tenancy.example_code",
    ],
    "domains-live": ["shop.example.com storefront live"],
    "domains-not-published": ["shop.example.com storefront live not-published"],
    "domains-site-not-there": [
      "shop.example.com storefront certifying site-not-there",
    ],
    "domains-leads-on": [
      "www.example.com storefront live",
      "shop.example.com storefront live leads-on www.example.com",
    ],
    "domains-several": SEVERAL,
    "domains-moving": ["admin.example.com dashboard waiting"],
    "domains-refused": ["shop.example.com storefront waiting"],
    "domains-read-only": SEVERAL,
    "domains-not-allowed": SEVERAL,
  };
  for (const name of DOMAIN_STATES) {
    assert.equal(sampleStateOf("1", name), name);
    if (name === "domains-failed" || name === "domains-silent") continue;
    assert.deepEqual(await linesOf(sampleDomains(name)), table[name], name);
  }

  const moving = sampleDomains("domains-moving");
  for (const step of ["waiting", "waiting", "elsewhere", "certifying", "live"])
    assert.deepEqual(
      await linesOf(moving),
      [`admin.example.com dashboard ${step}`],
      step,
    );

  const noAnswer = { code: "unavailable", kind: "no-answer" };
  const failed = sampleDomains("domains-failed");
  for (let time = 0; time < 2; time += 1)
    await assert.rejects(read(failed), noAnswer);

  const own = new AbortController();
  let ended = false;
  const silent = read(sampleDomains("domains-silent"), own.signal).catch(
    (fault: DataFault) => {
      ended = true;
      return fault.kind;
    },
  );
  // Longer than every other answer of the sample takes.
  await read(sampleDomains("domains-live"));
  assert.equal(ended, false);
  own.abort();
  assert.equal(await silent, "no-answer");

  // In the other states there are several, and the faults are the ones of every other call.
  for (const name of ["signed-in", "second-person", "publish-live"] as const)
    assert.deepEqual(await linesOf(sampleDomains(name)), SEVERAL, name);
  for (const [name, kind] of [
    ["signed-out", "refused"],
    ["refused", "refused"],
    ["no-answer", "no-answer"],
  ] as [SampleState, string][]) {
    const domains = sampleDomains(name);
    await assert.rejects(read(domains), { kind }, name);
    await assert.rejects(
      domains.enter("new.example.com", "storefront"),
      { kind },
      name,
    );
    await assert.rejects(domains.takeBack("shop.example.com"), { kind }, name);
  }
});

test("a domain of the sample has its entry and its times, and where nothing else is said the site is at ForgeCart", async () => {
  const { names, site, dashboardAddress } = await read(
    sampleDomains("domains-waiting"),
  );
  assert.deepEqual(site, { address: OUR_ADDRESS, published: true });
  assert.equal(dashboardAddress, "https://d-sample.example.net");
  assert.deepEqual(names[0].entry, {
    value: "forgecart-shop=sample-1",
    places: ["_forgecart.shop.example.com", "_forgecart.example.com"],
  });
  assert.deepEqual(names[0].lookedAt, new Date("2026-06-01T11:57:00Z"));
  assert.deepEqual(names[0].endsAt, new Date("2026-06-06T12:00:00Z"));

  const several = await read(sampleDomains("domains-several"));
  assert.deepEqual(
    several.names.map(({ host }) => host?.target),
    [
      "names.example.net",
      "names.example.net",
      undefined,
      "names.example.net",
      undefined,
    ],
  );
});

test("a domain of the sample can be entered once and taken back, and the site leaves it with the next reading", async () => {
  const domains = sampleDomains("domains-live");
  const added = await domains.enter("new.example.com", "dashboard");
  assert.equal(added.proof, "waiting");
  assert.equal(added.lookedAt, null);
  assert.equal(await domains.enter("new.example.com", "dashboard"), added);
  assert.deepEqual(await linesOf(domains), [
    "shop.example.com storefront live",
    "new.example.com dashboard waiting",
  ]);
  await domains.takeBack("shop.example.com");
  const { names, site } = await read(domains);
  assert.deepEqual(names, [added]);
  assert.deepEqual(site, { address: OUR_ADDRESS, published: true });
  // Another maker remembers nothing of it.
  assert.equal((await linesOf(sampleDomains("domains-live"))).length, 1);

  const refusing = sampleDomains("domains-refused");
  const saidNo = {
    kind: "said-no",
    code: "sample.refused",
    text: "The server said no.",
  };
  await assert.rejects(refusing.enter("new.example.com", "dashboard"), saidNo);
  await assert.rejects(refusing.takeBack("shop.example.com"), saidNo);
  assert.equal((await read(refusing)).names.length, 1);
});
