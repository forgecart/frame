import assert from "node:assert/strict";
import { test } from "node:test";

import { nameTyped } from "./name-typed.ts";

/** A domain of this many letters, in parts that are none too long. */
function domainOf(letters: number): string {
  const end = ".example.com";
  const rest = letters - end.length;
  const parts = `${"a".repeat(59)}.`.repeat(4).slice(0, rest);
  return parts + end;
}

test("ODPG-0050 capitals, blanks, http before the domain, a path, a query, a port and one dot at the end go, and other letters get their xn-- form", () => {
  for (const typed of [
    "shop.example.com",
    "Shop.Example.COM",
    " shop.example.com. ",
    "https://shop.example.com/cups?a=1",
    "http://shop.example.com",
    "Https://Shop.example.com/x",
    "shop.example.com:8443",
  ])
    assert.equal(nameTyped(typed), "shop.example.com", typed);
  assert.equal(nameTyped("bücher.example.com"), "xn--bcher-kva.example.com");
});

test("ODPG-0051 a name of one part, the number of a machine, an e-mail address and what breaks the rule are no domains", () => {
  for (const typed of [
    "",
    "  ",
    "https://",
    "localhost",
    "203.0.113.7",
    "mira@shop.example",
    "shop_1.example.com",
    "-a.example.com",
    "a-.example.com",
    "shop.example.com..",
    "shop example.com",
    "shop.example.1a",
    `${"a".repeat(64)}.example.com`,
    domainOf(243),
    "a.b.c.d.e.f.g.h.i.j.k",
  ])
    assert.equal(nameTyped(typed), null, typed);

  // The longest that the rule lets through.
  for (const typed of [
    `${"a".repeat(63)}.example.com`,
    domainOf(242),
    "a.b.c.d.e.f.g.h.i.j",
  ])
    assert.equal(nameTyped(typed), typed);
  assert.equal(domainOf(242).length, 242);
  assert.equal(domainOf(243).length, 243);
});
