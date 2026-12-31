/** Where a person lands who holds no `returnTo` that may be followed. */
const DASHBOARD_HOME = "/dashboard";

/**
 * The path a person goes to once signed in: the `returnTo` when that is a path of
 * this dashboard, and `/dashboard` otherwise. It is rooted at `/` and never
 * protocol-relative (`//host`, or `/\host`, which browsers read as `//host`), and so
 * never carries a scheme. A `returnTo` that a stranger can set is an open redirect,
 * and one wearing the dashboard's own domain is a most convincing phishing link.
 */
export function resolveReturnTo(returnTo: string | null): string {
  if (!returnTo?.startsWith("/")) return DASHBOARD_HOME;
  if (returnTo.startsWith("//") || returnTo.includes("\\"))
    return DASHBOARD_HOME;
  // A browser leaves tabs and line breaks out of an address: `/<tab>/host` is `//host` to it.
  if (/[\t\n\r]/.test(returnTo)) return DASHBOARD_HOME;
  return returnTo;
}
