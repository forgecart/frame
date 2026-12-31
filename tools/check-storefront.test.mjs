import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const tool = join(import.meta.dirname, "check-storefront.mjs");

/** Runs the check on a small repository that holds these files. */
function check(t, files) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "frame-storefront-")));
  t.after(() => rmSync(root, { recursive: true }));
  const all = {
    "apps/storefront/tsconfig.json": JSON.stringify({
      compilerOptions: {
        module: "esnext",
        moduleResolution: "bundler",
        allowImportingTsExtensions: true,
        noEmit: true,
        types: [],
      },
    }),
    ...files,
  };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return spawnSync(process.execPath, [tool, root], { encoding: "utf8" });
}

test("refuses a storefront that reaches a file of the dashboard, and names the file", (t) => {
  const run = check(t, {
    "apps/dashboard/src/menu.ts": "export const menu = 1;",
    "apps/storefront/src/header.ts":
      'export { menu } from "../../dashboard/src/menu.ts";',
    "apps/storefront/src/page.ts": 'import "./header.ts";',
  });
  assert.equal(
    run.stderr,
    "The storefront holds files of the dashboard:\napps/dashboard/src/menu.ts\n",
  );
  assert.equal(run.status, 1);
});

test("lets a storefront pass that uses a package beside the dashboard", (t) => {
  const run = check(t, {
    "apps/dashboard/src/menu.ts": "export const menu = 1;",
    "apps/storefront/src/page.ts":
      'export { name } from "../../../packages/ui/src/name.ts";',
    "packages/ui/src/name.ts": 'export const name = "shop";',
  });
  assert.equal(
    run.stdout,
    "1 files of the storefront, none of the dashboard.\n",
  );
  assert.equal(run.status, 0);
});

test("is not green when it has read no file of the storefront", (t) => {
  const run = check(t, {
    "apps/storefront/tsconfig.json": '{ "files": ["../other.ts"] }',
    "apps/other.ts": "export {};",
  });
  assert.equal(run.stderr, "TypeScript names no file of the storefront.\n");
  assert.equal(run.status, 1);
});
