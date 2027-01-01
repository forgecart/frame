import { capitalized } from "./list-noun.util.ts";
import { isReservedLocaleSegment } from "./slug.util.ts";

/** What the merchant calls the pages that one file of the storefront draws for his records. */
const PAGES_OF_RECORDS: Readonly<Record<string, string>> = {
  "/products/[slug]": "Product pages",
  "/pages/[slug]": "Your own pages",
};

/**
 * A page of the storefront as the merchant knows it, by the last part of its address: `/about-us` is
 * "About us". An address that stands for many pages is called after what they are: `/products/[slug]`
 * is "Product pages".
 */
export function storefrontPageName(path: string): string {
  const plain = withoutLanguage(path);
  const known = PAGES_OF_RECORDS[plain];
  if (known !== undefined) return known;
  const parts = partsOf(plain);
  const last = parts.at(-1);
  if (last === undefined) return "Home page";
  if (!isPlaceholder(last)) return inWords(last);
  const under = parts.filter((part) => !isPlaceholder(part)).at(-1);
  return under === undefined ? "Other pages" : `${inWords(under)} pages`;
}

/** The path without the language in front of it: `/de/about` is the page `/about`. */
export function withoutLanguage(path: string): string {
  const parts = partsOf(path);
  const first = parts.at(0) ?? "";
  return `/${(isReservedLocaleSegment(first) ? parts.slice(1) : parts).join("/")}`;
}

function partsOf(path: string): readonly string[] {
  return path.split("/").filter((part) => part !== "");
}

/** `[slug]`, `[...rest]`: the place of a part that differs from page to page. */
function isPlaceholder(part: string): boolean {
  return part.startsWith("[");
}

function inWords(part: string): string {
  return capitalized(inLetters(part).replace(/[-_]+/g, " ").trim());
}

/** A part of an address in its letters: a browser writes "grün" as `gr%C3%BCn` in it. */
function inLetters(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    // A lone `%` in it: the address was not written by a browser, and is read as it stands.
    return part;
  }
}
