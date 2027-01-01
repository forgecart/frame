import assert from "node:assert/strict";
import { test } from "node:test";

import { websitePlaceOf } from "./website-place.util.ts";

const published = "https://blue-cups.shop.example";
const preview = "https://preview.blue-cups.shop.example";

test("the published address counts while the site runs or is built anew, and not once it was stopped", () => {
  for (const phase of [
    "running",
    "building",
    "staging",
    "restarting",
    "failed",
  ] as const)
    assert.deepEqual(
      websitePlaceOf({ phase, published, preview }),
      { address: published, published: true },
      phase,
    );
  assert.deepEqual(websitePlaceOf({ phase: "idle", published, preview }), {
    address: preview,
    published: false,
  });
  assert.deepEqual(
    websitePlaceOf({ phase: "idle", published, preview: null }),
    { address: null, published: false },
  );
});

test("a first publish leads to the preview until the site has an address", () => {
  assert.deepEqual(
    websitePlaceOf({ phase: "building", published: null, preview }),
    { address: preview, published: false },
  );
});
