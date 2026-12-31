import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { IMAGE } from "./browser.mjs";

const read = (path) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");
const recipe = read(".factory/stack/Dockerfile");
const probe = read(".factory/stack/probe");

test("the builder has the browser, the Node and the pnpm of this repository", () => {
  const node = read(".node-version").trim();
  const [, pnpm] = JSON.parse(read("package.json")).packageManager.split("@");
  assert.equal(recipe.split("\n")[0], `FROM ${IMAGE}`);
  assert.match(recipe, new RegExp(`^ARG NODE_VERSION=${node}$`, "m"));
  assert.match(recipe, new RegExp(`^ARG PNPM_VERSION=${pnpm}$`, "m"));
  assert.match(probe, new RegExp(`^want node .* v${node}$`, "m"));
  assert.match(probe, new RegExp(`^want pnpm .* ${pnpm}$`, "m"));
});

test("the builder's workflow ends in the same gate as the profile", () => {
  const gateOf = (name) =>
    JSON.parse(read(`.factory/workflows/${name}.json`)).steps.gate.argv[2];
  const inProfile = read(".factory/repository.yaml")
    .split("    run: |\n")[1]
    .replace(/^ {6}/gm, "");
  assert.equal(gateOf("feature"), inProfile);
  assert.equal(gateOf("env-probe"), inProfile);
});
