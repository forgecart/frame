import assert from "node:assert/strict";
import { test } from "node:test";

import type { OwnDomain, Site } from "./domains.ts";
import { ourSite, stepOf, type DomainStep } from "./step.ts";

type Host = NonNullable<OwnDomain["host"]>;

const TARGET = "names.example.net";
const OUR_ADDRESS = "https://sample-store.example.net";

const TXT = {
  type: "TXT",
  name: "_forgecart.shop.example.com",
  value: "forgecart-proof=sample",
} as const;
const CNAME = {
  type: "CNAME",
  name: "shop.example.com",
  value: TARGET,
} as const;

function hostIn(state: Host["state"], faultCode: string | null = null): Host {
  return { state, faultCode, target: TARGET };
}

/** `shop.example.com` for the storefront, proved and with a live host, but for what `changes` says. */
function domainWith(changes: Partial<OwnDomain> = {}): OwnDomain {
  return {
    id: "domain-1",
    name: "shop.example.com",
    use: "storefront",
    proof: "proved",
    found: "entry",
    lookedAt: null,
    endsAt: null,
    entry: {
      value: TXT.value,
      places: ["_forgecart.shop.example.com", "_forgecart.example.com"],
    },
    host: hostIn("live"),
    ...changes,
  };
}

const SHOP = domainWith();
const WWW = domainWith({ id: "domain-2", name: "www.example.com" });
const ADMIN = domainWith({
  id: "domain-3",
  name: "admin.example.com",
  use: "dashboard",
});
const NAMES = [SHOP, WWW, ADMIN];

function siteAt(address: string | null, published = true): Site {
  return { address, published };
}

const AT_SHOP = siteAt("https://shop.example.com");

test("ODPG-0001 each row of the table gives its step, its note and its entry", () => {
  const rows: [
    row: string,
    changes: Partial<OwnDomain>,
    site: Site | null,
    expected: DomainStep,
  ][] = [
    [
      "1",
      { proof: "taken", found: "other-shop" },
      AT_SHOP,
      { step: "taken", note: null, entry: null },
    ],
    ...([null, "entry", "nothing"] as const).map(
      (found): (typeof rows)[number] => [
        `2, found ${found}`,
        { proof: "waiting", found },
        AT_SHOP,
        { step: "waiting", note: null, entry: TXT },
      ],
    ),
    ...(["other-shop", "no-answer"] as const).map(
      (found): (typeof rows)[number] => [
        `2, found ${found}`,
        { proof: "waiting", found },
        AT_SHOP,
        { step: "waiting", note: { kind: found }, entry: TXT },
      ],
    ),
    [
      "3, no host",
      { host: null },
      AT_SHOP,
      { step: "certifying", note: null, entry: null },
    ],
    [
      "3, ended",
      { host: hostIn("ended", "tenancy.example_code") },
      AT_SHOP,
      { step: "certifying", note: null, entry: null },
    ],
    [
      "4",
      { host: hostIn("elsewhere", "tenancy.package_off") },
      AT_SHOP,
      { step: "elsewhere", note: { kind: "package-off" }, entry: CNAME },
    ],
    [
      "5",
      { host: hostIn("certifying", "tenancy.domain_certificate_failed") },
      AT_SHOP,
      {
        step: "certifying",
        note: { kind: "certificate-refused" },
        entry: null,
      },
    ],
    [
      "6",
      { use: "dashboard" },
      null,
      { step: "live", note: null, entry: null },
    ],
    ["7", {}, AT_SHOP, { step: "live", note: null, entry: null }],
    [
      "8",
      {},
      siteAt("https://shop.example.com", false),
      { step: "live", note: { kind: "not-published" }, entry: null },
    ],
    [
      "9",
      {},
      siteAt("https://www.example.com"),
      {
        step: "live",
        note: { kind: "leads-on", name: "www.example.com" },
        entry: null,
      },
    ],
    ...[
      siteAt("https://elsewhere.example.org"),
      siteAt("no address at all"),
      siteAt(null),
      null,
    ].map((site): (typeof rows)[number] => [
      `10, site ${site && site.address}`,
      {},
      site,
      { step: "certifying", note: { kind: "site-not-there" }, entry: null },
    ]),
  ];

  for (const [row, changes, site, expected] of rows) {
    const domain = domainWith(changes);
    assert.deepEqual(
      stepOf(domain, site, [domain, WWW, ADMIN]),
      expected,
      `row ${row}`,
    );
  }
});

test("ODPG-0002 a proof that is not known counts as waiting and a host that is not known as none, and neither fails", () => {
  // The engine can be newer than the types, which do not allow such a word.
  const laterProof = "later-word" as OwnDomain["proof"];
  const laterState = "later-word" as Host["state"];

  assert.deepEqual(
    stepOf(
      domainWith({ proof: laterProof, found: "other-shop" }),
      AT_SHOP,
      NAMES,
    ),
    { step: "waiting", note: null, entry: TXT },
  );
  assert.deepEqual(
    stepOf(
      domainWith({ host: hostIn(laterState, "tenancy.example_code") }),
      AT_SHOP,
      NAMES,
    ),
    { step: "certifying", note: null, entry: null },
  );
});

test("ODPG-0003 a name for the storefront is live only while the site is known to stand at it, or at another name of the storefront", () => {
  assert.deepEqual(stepOf(SHOP, AT_SHOP, NAMES), {
    step: "live",
    note: null,
    entry: null,
  });
  assert.deepEqual(stepOf(SHOP, siteAt("https://www.example.com"), NAMES), {
    step: "live",
    note: { kind: "leads-on", name: "www.example.com" },
    entry: null,
  });
  for (const site of [
    siteAt("https://admin.example.com"),
    siteAt(OUR_ADDRESS),
    siteAt(null),
    null,
  ])
    assert.deepEqual(
      stepOf(SHOP, site, NAMES),
      { step: "certifying", note: { kind: "site-not-there" }, entry: null },
      `site ${site && site.address}`,
    );
});

test("ODPG-0004 a code that the step says already gives no note, the known ones give theirs, and an unknown one is handed on", () => {
  const notes: [code: string | null, note: DomainStep["note"]][] = [
    [null, null],
    ["tenancy.domain_leads_elsewhere", null],
    ["tenancy.domain_certificate_failed", { kind: "certificate-refused" }],
    ["tenancy.domain_service_unreachable", { kind: "service-away" }],
    ["tenancy.package_off", { kind: "package-off" }],
    ["tenancy.example_code", { kind: "code", code: "tenancy.example_code" }],
  ];
  for (const state of ["elsewhere", "certifying"] as const)
    for (const [code, note] of notes) {
      const domain = domainWith({ host: hostIn(state, code) });
      const answer = stepOf(domain, null, [domain]);
      assert.equal(answer.step, state);
      assert.deepEqual(answer.note, note, `${state}, ${code}`);
    }
});

test("ODPG-0005 the text goes to the nearest place, and the CNAME leads the name itself to its target", () => {
  const waiting = domainWith({ proof: "waiting", found: null, host: null });
  assert.deepEqual(stepOf(waiting, null, [waiting]).entry, {
    type: "TXT",
    name: "_forgecart.shop.example.com",
    value: waiting.entry.value,
  });

  const nowhere = { ...waiting, entry: { ...waiting.entry, places: [] } };
  assert.equal(stepOf(nowhere, null, [nowhere]).entry, null);

  const elsewhere = domainWith({ host: hostIn("elsewhere") });
  assert.deepEqual(stepOf(elsewhere, null, [elsewhere]).entry, {
    type: "CNAME",
    name: "shop.example.com",
    value: "names.example.net",
  });
});

test("ODPG-0013 the site's address counts as ForgeCart's only where its host is none of the shop's own names", () => {
  assert.equal(ourSite(siteAt(OUR_ADDRESS), NAMES), OUR_ADDRESS);
  assert.equal(ourSite(AT_SHOP, NAMES), null);
  assert.equal(ourSite(AT_SHOP, [WWW, ADMIN]), "https://shop.example.com");
  // Whatever the use of the name.
  assert.equal(ourSite(siteAt("https://admin.example.com"), NAMES), null);
  assert.equal(ourSite(siteAt(null), NAMES), null);
  assert.equal(ourSite(null, NAMES), null);
});
