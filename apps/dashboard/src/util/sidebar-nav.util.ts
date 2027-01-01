import type {
  MenuItem,
  MenuSection,
  OpenEntry,
} from "../type/sidebar.types.ts";

import { urlPath } from "./stream/stream-url.ts";

/** Home is the dashboard's root: every other route begins with it. */
const HOME_ROUTE = "/dashboard";

/** An address of the menu, and where it stands there. */
interface MenuAddress extends OpenEntry {
  readonly address: string;
  /** What the open page's query must say besides, as pairs. */
  readonly pairs: readonly (readonly [string, string])[];
}

/**
 * Whether an entry's page is the open one. An entry stays active on the pages
 * below its own, by whole path segments: `/subscriptions` never matches
 * `/subscriptions-x`. Home matches its own page alone, or it would be active
 * everywhere.
 */
export function isRouteActive(url: string, route: string | undefined): boolean {
  if (!route) return false;
  const path = urlPath(url);
  if (path === route) return true;
  return route !== HOME_ROUTE && path.startsWith(`${route}/`);
}

/**
 * Where the open page stands in the menu: at the entry whose address is the
 * page's own or, of all that lie above it, the closest one. It is looked for in
 * the whole menu, so one row alone stands for a page, also where the address of
 * one entry lies above another's, or says less of the same page. `null` when the
 * page belongs to no entry.
 */
export function openEntryOf(
  url: string,
  sections: readonly MenuSection[],
): OpenEntry | null {
  const query = new URLSearchParams(
    url.split("#", 1)[0].slice(urlPath(url).length),
  );
  let open: MenuAddress | null = null;
  for (const place of sections
    .flatMap((section) => section.items)
    .flatMap(addressesOf)) {
    if (!isRouteActive(url, place.address)) continue;
    if (place.pairs.some(([key, value]) => query.get(key) !== value)) continue;
    if (open === null || isCloser(place, open)) open = place;
  }
  return open;
}

/** The longer address is the closer one; of two alike, the one that says more of the page. */
function isCloser(place: MenuAddress, open: MenuAddress): boolean {
  const further = place.address.length - open.address.length;
  return further === 0 ? place.pairs.length > open.pairs.length : further > 0;
}

/** What an entry of the menu stands for: the addresses of its rows, then its own and the pages without a row. */
function addressesOf(item: MenuItem): MenuAddress[] {
  const { children, unlisted = [] } = item;
  const row = children === undefined ? item : null;
  return [
    ...(children ?? []).flatMap((child) =>
      ownAddresses(child).map((address) => ({ ...address, item, row: child })),
    ),
    ...[item, ...unlisted]
      .flatMap(ownAddresses)
      .map((address) => ({ ...address, item, row })),
  ];
}

/** An entry's own address with what it says of the page, and the ones that belong to it. */
function ownAddresses(
  item: MenuItem,
): Pick<MenuAddress, "address" | "pairs">[] {
  const { route, query = {}, activeUnder = [] } = item;
  const under = activeUnder.map((address) => ({ address, pairs: [] }));
  return route === undefined
    ? under
    : [{ address: route, pairs: Object.entries(query) }, ...under];
}

/** The same menu in objects of its own: nobody who has it writes into the menu everybody shares. */
export function withOwnState(sections: readonly MenuSection[]): MenuSection[] {
  return sections.map((section) => ({
    ...section,
    items: section.items.map((item) => ({
      ...item,
      children: item.children?.map((child) => ({ ...child })),
    })),
  }));
}
