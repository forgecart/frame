import type { MenuItem, MenuSection } from "../../type/sidebar.types.ts";

/**
 * WHAT A LIVE TURN'S FRAME READS OFF ITS PAGE — the page's own title and the
 * trail before it. A turn draws no heading of its own: the page's header is
 * the heading, and what is read here labels the turn's article, heads its
 * shimmer once it unmounts and is what an arrival announces.
 *
 * The shared page header first (`PageHeader`: its title by test id, its
 * crumbs under `nav[aria-label="Breadcrumb"]`), else the page's first `h1`.
 * A page that draws neither is named by the navigation ({@link navLabelFor}).
 */

/** The shared page header's title. */
const HEADER_TITLE = '[data-testid="page-header-title"]';

/** One crumb of the shared page header's trail. */
const HEADER_CRUMB = 'nav[aria-label="Breadcrumb"] a';

/** The shared page header a title belongs to. */
const HEADER = '[data-testid="page-header"]';

/** The shared page header's trail, at either density. */
const HEADER_TRAIL = 'nav[aria-label="Breadcrumb"]';

/** Between two crumbs of a trail. */
const TRAIL_JOIN = " › ";

/** What a turn is called when neither its page nor the navigation names it. */
export const UNNAMED_TURN = "Page";

/** One place the navigation leads to, and what it calls it. */
export interface NavPlace {
  readonly label: string;
  readonly route: string;
}

/** The page's heading element — the header's title, else its first `h1` — or `null`. */
export function turnHeadingOf(page: Element): HTMLElement | null {
  const heading = page.querySelector(HEADER_TITLE) ?? page.querySelector("h1");
  return heading instanceof HTMLElement ? heading : null;
}

/** The page's title and the trail before it, each `''` where the page draws none. */
export function readTurnHeading(page: Element): {
  title: string;
  trail: string;
} {
  const title = textOf(turnHeadingOf(page));
  const trail = Array.from(page.querySelectorAll(HEADER_CRUMB), textOf).filter(
    (crumb) => crumb !== "" && crumb !== title,
  );
  return { title, trail: trail.join(TRAIL_JOIN) };
}

/** One crumb of a heading's trail, as the compact title pill draws it. */
export interface TurnCrumb {
  readonly label: string;
  /** The live header's own routed link for this crumb — `null` where it draws plain text. */
  readonly link: HTMLAnchorElement | null;
}

/**
 * The crumbs BEFORE a heading's title, read off the page header the heading
 * belongs to (never another header the page draws): every crumb but the
 * current page's (`aria-current`) and a last one that repeats the title, each
 * with its live routed link when it has one. A heading outside a page header
 * (a page's bare `h1`) has no trail.
 */
export function readTurnCrumbs(
  heading: Element,
  title: string,
): readonly TurnCrumb[] {
  const trail = heading.closest(HEADER)?.querySelector(HEADER_TRAIL) ?? null;
  if (trail === null) return [];
  const read = Array.from(
    trail.querySelectorAll("li"),
    (item): TurnCrumb | null => {
      if (item.querySelector("[aria-current]") !== null) return null;
      const link = item.querySelector("a[href]");
      const label = textOf(item);
      return label === ""
        ? null
        : { label, link: link instanceof HTMLAnchorElement ? link : null };
    },
  ).filter((crumb): crumb is TurnCrumb => crumb !== null);
  return read.at(-1)?.label === title ? read.slice(0, -1) : read;
}

/** Every place the menu leads to. */
export function navPlaces(
  sections: readonly MenuSection[],
): readonly NavPlace[] {
  return sections.flatMap((section) => placesOf(section.items));
}

/**
 * What the navigation calls `path`: the label of the place it IS, else of the
 * place whose route is the longest one above it — or `null` when none leads
 * there. A place every other place hangs under (Home, at the shell's root)
 * names only itself: above everything, it says nothing about a page.
 */
export function navLabelFor(
  path: string,
  places: readonly NavPlace[],
): string | null {
  let best: NavPlace | null = null;
  for (const place of places) {
    const leads =
      path === place.route ||
      (isAbove(place.route, path) && !aboveAll(place, places));
    if (leads && (best === null || place.route.length > best.route.length))
      best = place;
  }
  return best?.label ?? null;
}

/** Where the entries lead, and the pages they have no row for. */
function placesOf(items: readonly MenuItem[]): readonly NavPlace[] {
  return items.flatMap((item) => {
    const below = placesOf([
      ...(item.children ?? []),
      ...(item.unlisted ?? []),
    ]);
    if (item.route === undefined) return below;
    return [{ label: item.label, route: item.route }, ...below];
  });
}

function isAbove(route: string, path: string): boolean {
  return path.startsWith(`${route}/`);
}

function aboveAll(place: NavPlace, places: readonly NavPlace[]): boolean {
  return places.every(
    (other) => other.route === place.route || isAbove(place.route, other.route),
  );
}

/** An element's text as one line, `''` for none. */
export function textOf(element: Element | null): string {
  return element?.textContent.replace(/\s+/g, " ").trim() ?? "";
}
