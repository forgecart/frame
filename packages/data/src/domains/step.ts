import type { OwnDomain, Site } from "./domains.ts";

/** How far a domain is, what is to be said about it, and the entry its owner still has to make. */
export interface DomainStep {
  step: "waiting" | "taken" | "elsewhere" | "certifying" | "live";
  note: DomainNote | null;
  entry: { type: "TXT" | "CNAME"; name: string; value: string } | null;
}

export type DomainNote =
  | {
      kind:
        | "other-shop"
        | "no-answer"
        | "certificate-refused"
        | "service-away"
        | "package-off"
        | "not-published"
        | "site-not-there";
    }
  | { kind: "leads-on"; name: string }
  | { kind: "code"; code: string };

/**
 * Makes one step of the engine's three answers: the proof, the host and the site.
 *
 * The engine can be newer than this code and say a word that the types do not
 * know. So the last branch of each choice is the careful one, and never `live`.
 */
export function stepOf(
  domain: OwnDomain,
  site: Site | null,
  names: readonly OwnDomain[],
): DomainStep {
  switch (domain.proof) {
    case "taken":
      return { step: "taken", note: null, entry: null };
    case "proved":
      return provedStepOf(domain, site, names);
    case "waiting":
      return {
        step: "waiting",
        note: noteOfLook(domain.found),
        entry: textEntryOf(domain),
      };
    default:
      return { step: "waiting", note: null, entry: textEntryOf(domain) };
  }
}

/** The site's address at ForgeCart; null where it stands at one of the shop's own names, or there is none. */
export function ourSite(
  site: Site | null,
  names: readonly OwnDomain[],
): string | null {
  if (site === null || names.some(({ name }) => standsAt(site, name)))
    return null;
  return site.address;
}

function provedStepOf(
  domain: OwnDomain,
  site: Site | null,
  names: readonly OwnDomain[],
): DomainStep {
  const { host } = domain;
  switch (host?.state) {
    case "elsewhere":
      return {
        step: "elsewhere",
        note: noteOfCode(host.faultCode),
        entry: { type: "CNAME", name: domain.name, value: host.target },
      };
    case "certifying":
      return {
        step: "certifying",
        note: noteOfCode(host.faultCode),
        entry: null,
      };
    case "live":
      return domain.use === "dashboard"
        ? { step: "live", note: null, entry: null }
        : storefrontStepOf(domain, site, names);
    default:
      // No host, one that has ended, or a word that is not known.
      return { step: "certifying", note: null, entry: null };
  }
}

/** The step of a storefront's name that leads to ForgeCart: it is live only while the site is known to stand there. */
function storefrontStepOf(
  domain: OwnDomain,
  site: Site | null,
  names: readonly OwnDomain[],
): DomainStep {
  if (standsAt(site, domain.name))
    return {
      step: "live",
      note: site?.published ? null : { kind: "not-published" },
      entry: null,
    };
  const other = names.find(
    ({ name, use }) => use === "storefront" && standsAt(site, name),
  );
  if (other)
    return {
      step: "live",
      note: { kind: "leads-on", name: other.name },
      entry: null,
    };
  return { step: "certifying", note: { kind: "site-not-there" }, entry: null };
}

/** An address that cannot be read stands at no name. */
function standsAt(site: Site | null, name: string): boolean {
  const address = site?.address;
  if (!address || !URL.canParse(address)) return false;
  return new URL(address).host === name;
}

function textEntryOf({ entry }: OwnDomain): DomainStep["entry"] {
  const nearest = entry.places.at(0);
  if (nearest === undefined) return null;
  return { type: "TXT", name: nearest, value: entry.value };
}

function noteOfLook(found: OwnDomain["found"]): DomainNote | null {
  return found === "other-shop" || found === "no-answer"
    ? { kind: found }
    : null;
}

function noteOfCode(code: string | null): DomainNote | null {
  switch (code) {
    case null:
    case "tenancy.domain_leads_elsewhere":
      // The step says it already.
      return null;
    case "tenancy.domain_certificate_failed":
      return { kind: "certificate-refused" };
    case "tenancy.domain_service_unreachable":
      return { kind: "service-away" };
    case "tenancy.package_off":
      return { kind: "package-off" };
    default:
      return { kind: "code", code };
  }
}
