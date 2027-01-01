import assert from "node:assert/strict";
import { test } from "node:test";

import { sourceFor } from "./use-first-steps.ts";

test("HOME-0026 without the word FRAME_HOME_GUIDE on the server there is no source of answers and nothing is asked, with sample data and without", async () => {
  assert.equal(sourceFor({ guide: false, sample: "first-steps-all" }), null);
  assert.equal(sourceFor({ guide: false, sample: "signed-in" }), null);
  assert.equal(sourceFor({ guide: false, sample: null }), null);
  // Made-up answers are never given where the server gives no sample data.
  assert.equal(sourceFor({ guide: true, sample: null }), null);

  const source = sourceFor({ guide: true, sample: "first-steps-one" });
  const { signal } = new AbortController();
  assert.equal(await source?.isDone("storefront", signal), true);
  assert.equal(await source?.isDone("domain", signal), false);
});
