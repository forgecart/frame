import assert from "node:assert/strict";
import { test } from "node:test";

import {
  storefrontPageName,
  withoutLanguage,
} from "./storefront-page-name.util.ts";

test("a page of the site is named by the last part of its address, in every language alike", () => {
  for (const [path, name] of [
    ["/", "Home page"],
    ["/de", "Home page"],
    ["/about-us", "About us"],
    ["/de/about-us", "About us"],
    ["/products/red-shirt", "Red shirt"],
    ["/products/[slug]", "Product pages"],
    ["/de/products/[slug]", "Product pages"],
    ["/pages/[slug]", "Your own pages"],
    ["/blog/[slug]", "Blog pages"],
    ["/[...rest]", "Other pages"],
    ["/gr%C3%BCn", "Grün"],
    ["/100%", "100%"],
  ] as const)
    assert.equal(storefrontPageName(path), name, path);

  assert.equal(withoutLanguage("/de/about"), "/about");
  assert.equal(withoutLanguage("/about"), "/about");
  assert.equal(withoutLanguage("/shop/about"), "/shop/about");
});
