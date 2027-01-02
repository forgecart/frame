import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

const repository = join(import.meta.dirname, "..");

/** Runs the lint of this repository on these files alone and gives the file and the rule of each fault. */
function lint(t: TestContext, files: Record<string, string>): string[] {
  const root = mkdtempSync(join(tmpdir(), "frame-lint-"));
  t.after(() => rmSync(root, { recursive: true }));
  copyFileSync(
    join(repository, ".oxlintrc.json"),
    join(root, ".oxlintrc.json"),
  );
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const run = spawnSync(
    process.execPath,
    [join(repository, "node_modules/oxlint/bin/oxlint"), "--format=json"],
    { cwd: root, encoding: "utf8" },
  );
  const { diagnostics, number_of_files } = JSON.parse(run.stdout) as {
    diagnostics: { filename: string; code: string }[];
    number_of_files: number;
  };
  assert.equal(number_of_files, Object.keys(files).length);
  return diagnostics.map(({ filename, code }) => `${filename} ${code}`).sort();
}

test("DFND-0195 an atom uses no molecule and no organism, a molecule no organism", (t) => {
  assert.deepEqual(
    lint(t, {
      "packages/ui/src/atom/by-path.ts":
        'export { menu } from "../molecule/menu/menu.tsx";',
      "packages/ui/src/atom/by-package.ts":
        'import { home } from "@frame/ui/organism/home/home.tsx";\nexport const all = [home];',
      "packages/ui/src/atom/later.ts":
        'export const menu = () => import("../molecule/menu/menu.tsx");',
      "apps/dashboard/src/molecule/menu.ts":
        'import type { Home } from "../organism/home/home.tsx";\nexport type All = Home[];',
      "apps/dashboard/src/atom/allowed.ts":
        'export { logo } from "./logo/logo.tsx";',
      "apps/dashboard/src/molecule/allowed.ts":
        'export { logo } from "../atom/logo/logo.tsx";\nexport { bar } from "./bar/bar.tsx";',
      "apps/dashboard/src/organism/allowed.ts":
        'export { menu } from "../molecule/menu.ts";\nexport { home } from "./home/home.tsx";',
    }),
    [
      "apps/dashboard/src/molecule/menu.ts eslint(no-restricted-imports)",
      "packages/ui/src/atom/by-package.ts eslint(no-restricted-imports)",
      "packages/ui/src/atom/by-path.ts eslint(no-restricted-imports)",
      "packages/ui/src/atom/later.ts eslint(no-restricted-imports)",
    ],
  );
});

test("DFND-0196 a part has at most 600 lines, without blank lines and comments", (t) => {
  const lines = (count: number) =>
    Array.from({ length: count }, (_, n) => `export const a${n} = ${n};`).join(
      "\n",
    );
  assert.deepEqual(
    lint(t, {
      "packages/ui/src/atom/longer.ts": lines(601),
      "packages/ui/src/atom/longest.ts": lines(600),
      "packages/ui/src/atom/explained.ts": `${"// Why.\n\n".repeat(100)}${lines(600)}`,
      "apps/dashboard/src/custom/longer.ts": lines(601),
      "apps/storefront/src/app/(custom)/longer.ts": lines(601),
      "apps/dashboard/src/page/longer.test.ts": lines(601),
    }),
    ["packages/ui/src/atom/longer.ts eslint(max-lines)"],
  );
});

test("DFND-0197 only packages/data and the server of an app call the engine", (t) => {
  const calls = [
    'fetch("/a");',
    'window.fetch("/a");',
    'globalThis.fetch("/a");',
    "export const all = [XMLHttpRequest, EventSource, WebSocket];",
    'export * from "@forgecart/sdk";',
    'export * from "@forgecart/sdk/shop";',
  ].join("\n");
  assert.deepEqual(
    lint(t, {
      "packages/ui/src/atom/calls.ts": calls,
      "packages/ui/src/molecule/calls.ts": 'export * from "@forgecart/sdk";',
      "apps/storefront/src/app/calls.ts":
        'fetch("/a");\nexport * from "@forgecart/sdk";',
      "packages/data/src/calls.ts": calls,
      "apps/dashboard/src/server/calls.ts": calls,
      "apps/dashboard/src/custom/calls.ts": calls,
      "apps/storefront/src/app/(custom)/calls.ts": calls,
      "packages/ui/src/atom/calls.test.ts": calls,
    }),
    [
      "apps/storefront/src/app/calls.ts eslint(no-restricted-globals)",
      "apps/storefront/src/app/calls.ts eslint(no-restricted-imports)",
      ...Array<string>(4).fill(
        "packages/ui/src/atom/calls.ts eslint(no-restricted-globals)",
      ),
      ...Array<string>(2).fill(
        "packages/ui/src/atom/calls.ts eslint(no-restricted-imports)",
      ),
      ...Array<string>(2).fill(
        "packages/ui/src/atom/calls.ts eslint(no-restricted-properties)",
      ),
      "packages/ui/src/molecule/calls.ts eslint(no-restricted-imports)",
    ],
  );
});
