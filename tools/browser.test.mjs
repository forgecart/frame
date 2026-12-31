import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { IMAGE } from "./browser.mjs";

const read = (path) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");

test("the browser image has the version of the tests", () => {
  const version = JSON.parse(read("package.json")).devDependencies[
    "@playwright/test"
  ];
  assert.equal(
    IMAGE.replace(/@sha256:[0-9a-f]{64}$/, ""),
    `mcr.microsoft.com/playwright:v${version}`,
  );
});

test("the run on GitHub has the browser image of a computer", () => {
  assert.equal(
    /^ +image: (.+)$/m.exec(read(".github/workflows/ci.yml"))?.[1],
    IMAGE,
  );
});
