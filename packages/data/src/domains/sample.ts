import { DataFault } from "../fault.ts";
import { sampleAnswers } from "../person/sample.ts";
import type { SampleState } from "../sample-data.ts";
import type {
  Domains,
  DomainUse,
  OwnDomain,
  OwnDomains,
  Site,
} from "./domains.ts";

/** The states of the sample data that show a shop's own domains. The person and the shop are the ones of `signed-in`. */
export const DOMAIN_STATES = [
  "domains-none",
  /** The entry was not found yet. */
  "domains-waiting",
  /** The entry of another shop was found. */
  "domains-other-shop",
  /** Nobody answered when the entry was looked for. */
  "domains-no-answer",
  /** Another shop has the domain. */
  "domains-taken",
  /** The name does not lead to ForgeCart. */
  "domains-elsewhere",
  /** The certificate is being made, without a fault or with one. */
  "domains-certifying",
  "domains-certificate-refused",
  "domains-service-away",
  "domains-package-off",
  "domains-unknown-code",
  "domains-live",
  /** All is ready, and nothing is published. */
  "domains-not-published",
  /** The name leads to ForgeCart, and the site does not stand there. */
  "domains-site-not-there",
  /** Two names for the storefront; the second leads on to the first. */
  "domains-leads-on",
  /** Five domains, each at another step. */
  "domains-several",
  /** One domain that is a step further at each reading from the third on. */
  "domains-moving",
  /** Each reading fails. */
  "domains-failed",
  /** A reading never ends. */
  "domains-silent",
  /** No domain can be entered or taken back. */
  "domains-refused",
  /** As `domains-several`. The person may only look at them. */
  "domains-read-only",
  /** As `domains-several`. The person may not even do that. */
  "domains-not-allowed",
] as const;

/** The time at which the pictures of this repository are taken. */
const NOW = Date.parse("2026-06-01T12:00:00Z");
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The address that the site has at ForgeCart. */
const OUR_ADDRESS = "https://sample-store.example.net";

const DASHBOARD_ADDRESS = "https://d-sample.example.net";

/** A domain that was entered just now. */
function entered(name: string, use: DomainUse = "storefront"): OwnDomain {
  const lastTwo = name.split(".").slice(-2).join(".");
  return {
    id: `domain-${name}`,
    name,
    use,
    proof: "waiting",
    found: null,
    lookedAt: null,
    endsAt: new Date(NOW + 5 * DAY_MS),
    entry: {
      value: "forgecart-shop=sample-1",
      places: [...new Set([`_forgecart.${name}`, `_forgecart.${lastTwo}`])],
    },
    host: null,
  };
}

/** One whose entry was looked for, and what was found. */
function waiting(
  name: string,
  use?: DomainUse,
  found: OwnDomain["found"] = "nothing",
): OwnDomain {
  return {
    ...entered(name, use),
    found,
    lookedAt: new Date(NOW - 3 * MINUTE_MS),
  };
}

function taken(name: string, use?: DomainUse): OwnDomain {
  return { ...waiting(name, use, "other-shop"), proof: "taken" };
}

/** One that is the shop's, and how far its name leads to ForgeCart. */
function proved(
  name: string,
  use: DomainUse | undefined,
  state: NonNullable<OwnDomain["host"]>["state"],
  faultCode: string | null = null,
): OwnDomain {
  return {
    ...waiting(name, use, "entry"),
    proof: "proved",
    endsAt: null,
    host: { state, faultCode, target: "names.example.net" },
  };
}

function elsewhere(name: string, use?: DomainUse): OwnDomain {
  return proved(name, use, "elsewhere", "tenancy.domain_leads_elsewhere");
}

function certifying(
  name: string,
  use?: DomainUse,
  faultCode?: string,
): OwnDomain {
  return proved(name, use, "certifying", faultCode);
}

function live(name: string, use?: DomainUse): OwnDomain {
  return proved(name, use, "live");
}

interface List {
  readonly names: OwnDomain[];
  /** Where the site stands, when that is not ForgeCart's address. */
  readonly siteAt?: string;
  /** False where nothing is published. */
  readonly published?: boolean;
}

const SHOP = "shop.example.com";
const WWW = "www.example.com";
const ADMIN = "admin.example.com";
const AT_SHOP = `https://${SHOP}`;

const SEVERAL: List = {
  names: [
    live(SHOP),
    certifying(ADMIN, "dashboard"),
    waiting(WWW),
    elsewhere("shop.example.org", "dashboard"),
    taken("team.example.org", "dashboard"),
  ],
  siteAt: AT_SHOP,
};

/**
 * What a reading of `domains-several` answers. The sample itself answers by a
 * timer, and the clock of a picture stands still.
 */
export const SEVERAL_DOMAINS: OwnDomains = {
  names: SEVERAL.names,
  site: { address: AT_SHOP, published: true },
  dashboardAddress: DASHBOARD_ADDRESS,
};

/** The one domain of `domains-moving` at each reading; from the last on it stays. */
const MOVING = [
  waiting(ADMIN, "dashboard"),
  waiting(ADMIN, "dashboard"),
  elsewhere(ADMIN, "dashboard"),
  certifying(ADMIN, "dashboard"),
  live(ADMIN, "dashboard"),
];

const LISTS: Record<(typeof DOMAIN_STATES)[number], List> = {
  "domains-none": { names: [] },
  "domains-waiting": { names: [waiting(SHOP)] },
  "domains-other-shop": { names: [waiting(SHOP, "storefront", "other-shop")] },
  "domains-no-answer": { names: [waiting(SHOP, "storefront", "no-answer")] },
  "domains-taken": { names: [taken(SHOP)] },
  "domains-elsewhere": { names: [elsewhere(SHOP)] },
  "domains-certifying": { names: [certifying(SHOP)] },
  "domains-certificate-refused": {
    names: [
      certifying(SHOP, "storefront", "tenancy.domain_certificate_failed"),
    ],
  },
  "domains-service-away": {
    names: [
      certifying(SHOP, "storefront", "tenancy.domain_service_unreachable"),
    ],
  },
  "domains-package-off": {
    names: [certifying(SHOP, "storefront", "tenancy.package_off")],
  },
  "domains-unknown-code": {
    names: [certifying(SHOP, "storefront", "tenancy.example_code")],
  },
  "domains-live": { names: [live(SHOP)], siteAt: AT_SHOP },
  "domains-not-published": {
    names: [live(SHOP)],
    siteAt: AT_SHOP,
    published: false,
  },
  "domains-site-not-there": { names: [live(SHOP)] },
  "domains-leads-on": {
    names: [live(WWW), live(SHOP)],
    siteAt: `https://${WWW}`,
  },
  "domains-several": SEVERAL,
  "domains-moving": { names: [MOVING[0]] },
  "domains-failed": { names: [waiting(SHOP)] },
  "domains-silent": { names: [waiting(SHOP)] },
  "domains-refused": { names: [waiting(SHOP)] },
  "domains-read-only": SEVERAL,
  "domains-not-allowed": SEVERAL,
};

function listIn(state: SampleState): List {
  const name = DOMAIN_STATES.find((each) => each === state);
  return name === undefined ? SEVERAL : LISTS[name];
}

/** Waits until `signal` ends. */
function ended(signal: AbortSignal): Promise<void> {
  return new Promise((over) => {
    if (signal.aborted) over();
    else signal.addEventListener("abort", () => over(), { once: true });
  });
}

/** A shop's own domains, made up as `state` says, and the ways to enter one and to take one back. */
export function sampleDomains(state: SampleState): Domains {
  const { reachSignedIn } = sampleAnswers(state);
  const {
    names: first,
    siteAt = OUR_ADDRESS,
    published = true,
  } = listIn(state);
  let names = first;
  let site: Site = { address: siteAt, published };
  /** How many times these domains were read so far. */
  let readings = 0;

  async function reachWrite(): Promise<void> {
    await reachSignedIn();
    if (state === "domains-refused")
      throw new DataFault({
        code: "sample.refused",
        kind: "said-no",
        text: "The server said no.",
      });
  }

  return {
    async read({ signal }) {
      readings += 1;
      const moved = MOVING[Math.min(readings, MOVING.length) - 1];
      await reachSignedIn();
      if (state === "domains-silent") await ended(signal);
      if (state === "domains-silent" || state === "domains-failed")
        throw new DataFault({ code: "unavailable", kind: "no-answer" });
      if (state === "domains-moving")
        names = names.map((each) => (each.name === moved.name ? moved : each));
      return { names, site, dashboardAddress: DASHBOARD_ADDRESS };
    },

    async enter(name, use) {
      await reachWrite();
      const there = names.find((each) => each.name === name);
      if (there) return there;
      const domain = entered(name, use);
      names = [...names, domain];
      return domain;
    },

    async takeBack(name) {
      await reachWrite();
      names = names.filter((each) => each.name !== name);
      if (site.address === `https://${name}`)
        site = { ...site, address: OUR_ADDRESS };
    },
  };
}
