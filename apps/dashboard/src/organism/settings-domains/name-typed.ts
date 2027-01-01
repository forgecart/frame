/** One part of a domain: small letters, digits and hyphens, with no hyphen at its edge. */
const PART = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** The rule by which the engine takes a domain. */
function isDomain(host: string): boolean {
  if (host.length < 3 || host.length > 242) return false;
  const parts = host.split(".");
  return (
    parts.length >= 2 &&
    parts.length <= 10 &&
    parts.every((part) => PART.test(part)) &&
    /^[a-z]/.test(parts[parts.length - 1])
  );
}

/**
 * The domain in what a person typed or pasted, null where there is none. The engine
 * mends nothing, so capitals, a scheme, a path, a query, a port and one dot at the
 * end go here.
 */
export function nameTyped(text: string): string | null {
  const typed = text.trim();
  const address = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (!URL.canParse(address)) return null;
  const { hostname, username, password } = new URL(address);
  if (username || password) return null;
  const host = hostname.replace(/\.$/, "");
  return isDomain(host) ? host : null;
}
