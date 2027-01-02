import type { PageFile } from "../../page/page-file.ts";
import type {
  Params,
  QueryParams,
  TurnRecognition,
} from "../../type/stream/turn-route.types.ts";

import { urlPath } from "./stream-url.ts";

/** The first part of every address of the dashboard. */
const ROOT = "dashboard";

/**
 * The page that `url` means, found in `pages` WITHOUT opening anything: no
 * component is fetched. `null` for an address that no page has, for one outside
 * the dashboard, and for one that cannot be decoded.
 *
 * Where a page `opens` another one that is there, the other one is found, with
 * the query and the fragment of `url`.
 */
export function recognise(
  url: string,
  pages: readonly PageFile[],
): TurnRecognition | null {
  const asked = recognisedAt(url, pages);
  if (asked?.page.opens === undefined) return asked;
  const behind = url.slice(urlPath(url).length);
  return recognisedAt(`${asked.page.opens}${behind}`, pages) ?? asked;
}

/** The page that has the address itself, whatever it opens. */
function recognisedAt(
  url: string,
  pages: readonly PageFile[],
): TurnRecognition | null {
  const path = urlPath(url);
  const [search, ...behind] = url.slice(path.length).split("#");
  const parts = decoded(partsOf(path));
  const fragment = decoded(behind.length === 0 ? [] : [behind.join("#")]);
  if (parts === null || fragment === null || parts[0] !== ROOT) return null;

  const page = closestOf(pages.filter((one) => fits(one, parts)));
  if (page === null) return null;
  return {
    url,
    page,
    params: paramsOf(page, parts),
    query: queryOf(search),
    fragment: fragment.at(0) ?? null,
    host: hostOf(page, pages),
  };
}

/** What stands between the strokes of a path; an empty part counts for nothing. */
function partsOf(path: string): string[] {
  return path.split("/").filter((part) => part.length > 0);
}

/** Each text decoded once; `null` when one of them cannot be. */
function decoded(texts: readonly string[]): string[] | null {
  try {
    return texts.map((text) => decodeURIComponent(text));
  } catch {
    return null;
  }
}

/** A part of a page's address that takes every word: `:name`. */
function isChanging(part: string): boolean {
  return part.startsWith(":");
}

/** The page has as many parts as the path, each the same word or one that changes. */
function fits(page: PageFile, parts: readonly string[]): boolean {
  const own = partsOf(page.address);
  return (
    own.length === parts.length &&
    own.every((part, at) => isChanging(part) || part === parts[at])
  );
}

/** Of pages that fit one path, the one that names its parts exactly, compared from the front. */
function closestOf(fitting: readonly PageFile[]): PageFile | null {
  let closest: PageFile | null = null;
  for (const page of fitting) {
    if (closest === null || isCloser(page, closest)) closest = page;
  }
  return closest;
}

/** At the first place where the two differ, `page` has the fixed word. */
function isCloser(page: PageFile, other: PageFile): boolean {
  const others = partsOf(other.address).map(isChanging);
  const own = partsOf(page.address).map(isChanging);
  const at = own.findIndex((changing, place) => changing !== others[place]);
  return at >= 0 && !own[at];
}

/** The parts of the path that change, by the names in the page's address. */
function paramsOf(page: PageFile, parts: readonly string[]): Params {
  return Object.fromEntries(
    partsOf(page.address).flatMap((part, at) =>
      isChanging(part) ? [[part.slice(1), parts[at]]] : [],
    ),
  );
}

/** A word that stands once in the query with its text, one that stands there several times with all of them. */
function queryOf(search: string): QueryParams {
  const query = new URLSearchParams(search);
  return Object.fromEntries(
    [...new Set(query.keys())].map((name) => {
      const values = query.getAll(name);
      return [name, values.length === 1 ? values[0] : values];
    }),
  );
}

/** The page that `page` stands in; `null` when it names none, or one that is not there. */
function hostOf(page: PageFile, pages: readonly PageFile[]): PageFile | null {
  if (page.under === undefined) return null;
  return pages.find((one) => one.panes === page.under) ?? null;
}
