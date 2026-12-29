import assert from "node:assert/strict";
import { test } from "node:test";

import { faultsOf } from "./check-public.mjs";

// Each example is put together here, so that this file does not hold the form it speaks of.
const long = "a1B2c3D4e5".repeat(4);
const examples = {
  "a private key": ["-----BEGIN RSA PRIVATE", "KEY-----"].join(" "),
  "a key of Forgecart": ["fc", "v1", long].join("_"),
  "a token of GitHub": ["ghp", long].join("_"),
  "a token of npm": ["npm", long].join("_"),
  "a key of Anthropic or OpenAI": ["sk", "ant", long].join("-"),
  "a key of Stripe": ["sk", "live", long].join("_"),
  "a key of Google": "AI" + "za" + long.slice(0, 35),
  "a key of Amazon": "AK" + "IA" + "ABCDEFGHIJKLMNOP",
  "a signed token": ["ey" + "J" + long, "ey" + "J" + long, "x"].join("."),
  "a password in an address": ["postgres://shop:", "word@db/shop"].join(""),
  "an address of a private network": [192, 168, 1, 20].join("."),
};

for (const [what, text] of Object.entries(examples)) {
  test(`finds ${what}, says where and does not repeat it`, () => {
    assert.deepEqual(
      faultsOf("apps/one.ts", `const a = 1;\nconst b = "${text}";`),
      [`apps/one.ts:2: ${what}`],
    );
  });
}

test("finds files that hold keys by their name", () => {
  assert.equal(faultsOf("apps/shop/.env.local", "").length, 1);
  assert.equal(faultsOf("keys/server.pem", "").length, 1);
  assert.deepEqual(
    faultsOf("apps/shop/.env.example", "ENGINE_URL=https://example.com"),
    [],
  );
});

test("lets ordinary code and words pass", () => {
  const text =
    'import { Button } from "@forgecart/ui";\nfetch("https://example.com:8443/a@b");\nconst version = "10.34.10";';
  assert.deepEqual(faultsOf("apps/one.ts", text), []);
});
