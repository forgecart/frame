import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { test } from "node:test";

import ts from "typescript";

/** The first line of a file that stands in both apps. */
const LINE = "// This file stands in both apps, byte for byte.";

const APPS = ["dashboard", "storefront"];

/**
 * The files among `files`, texts by their path, that say they stand in both apps, and what is wrong with them: one that is
 * not the same in the other app, and one that imports a file outside of its app, since each app has to build alone.
 */
function twinsIn(files: ReadonlyMap<string, string>): {
  found: string[];
  faults: string[];
} {
  const found: string[] = [];
  const faults: string[] = [];
  for (const app of APPS) {
    const own = `apps/${app}/`;
    for (const [path, text] of files) {
      if (!path.startsWith(own) || text.split(/\r?\n/, 1)[0] !== LINE) continue;
      found.push(path);
      for (const other of APPS) {
        const twin = `apps/${other}/${path.slice(own.length)}`;
        if (files.get(twin) !== text)
          faults.push(`${path} is not the same as ${twin}`);
      }
      for (const { fileName } of ts.preProcessFile(text).importedFiles) {
        if (!fileName.startsWith(".")) continue;
        if (!posix.join(posix.dirname(path), fileName).startsWith(own))
          faults.push(`${path} imports ${fileName}, which is not in its app`);
      }
    }
  }
  return { found, faults };
}

/** The files below `folder` that git names, also those that are not committed yet. Each byte is one letter of its text. */
function filesBelow(folder: string): Map<string, string> {
  const root = join(import.meta.dirname, "..");
  const paths = execFileSync(
    "git",
    ["ls-files", "-z", "-c", "-o", "--exclude-standard", folder],
    { cwd: root, encoding: "utf8" },
  )
    .split("\0")
    // Git still names a file that was deleted and not committed.
    .filter((path) => path !== "" && existsSync(join(root, path)));
  return new Map(
    paths.map((path) => [path, readFileSync(join(root, path), "latin1")]),
  );
}

test("APPC-0008 a file that says it stands in both apps has the same bytes in the other one", () => {
  const same = `${LINE}\nimport { b } from "./b.ts";\nexport const a = b;\n`;
  const faultsOf = (files: Record<string, string>) =>
    twinsIn(new Map(Object.entries(files))).faults;

  assert.deepEqual(
    faultsOf({
      "apps/dashboard/src/a.ts": same,
      "apps/storefront/src/a.ts": same,
      // These do not say it.
      "apps/dashboard/src/own.ts": "export const own = 1;\n",
      "apps/storefront/src/own.ts": "export const own = 2;\n",
    }),
    [],
  );
  assert.deepEqual(
    faultsOf({
      "apps/dashboard/src/a.ts": same,
      "apps/storefront/src/a.ts": same.replace("const a", "const A"),
    }),
    [
      "apps/dashboard/src/a.ts is not the same as apps/storefront/src/a.ts",
      "apps/storefront/src/a.ts is not the same as apps/dashboard/src/a.ts",
    ],
  );
  assert.deepEqual(faultsOf({ "apps/storefront/src/a.ts": same }), [
    "apps/storefront/src/a.ts is not the same as apps/dashboard/src/a.ts",
  ]);
  for (const line of [
    'import { a } from "../../../tools/a.ts";',
    'import type { A } from "../../../tools/a.ts";',
    'export * from "../../../tools/a.ts";',
    'import "../../../tools/a.ts";',
    'export const a = () => import("../../../tools/a.ts");',
  ]) {
    const text = `${LINE}\n${line}\n`;
    assert.deepEqual(
      faultsOf({
        "apps/dashboard/src/a.ts": text,
        "apps/storefront/src/a.ts": text,
      }),
      APPS.map(
        (app) =>
          `apps/${app}/src/a.ts imports ../../../tools/a.ts, which is not in its app`,
      ),
      line,
    );
  }

  const { found, faults } = twinsIn(filesBelow("apps"));
  assert.deepEqual(faults, []);
  for (const app of APPS)
    for (const path of [
      "instrumentation.ts",
      "server/setting.ts",
      "server/start.ts",
    ])
      assert.ok(found.includes(`apps/${app}/src/${path}`), `${app} ${path}`);
});

test("no file of the dashboard names the key of the storefront", () => {
  const files = filesBelow("apps/dashboard");
  assert.ok(files.has("apps/dashboard/src/server/settings.ts"));
  assert.deepEqual(
    [...files]
      .filter(([, text]) => text.includes("FORGECART_CREDENTIAL"))
      .map(([path]) => path),
    [],
  );
});
