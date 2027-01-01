import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { heldFiles, isKept, readForm } from "./form.ts";

const own = readFileSync(
  join(import.meta.dirname, "../../release/form.json"),
  "utf8",
);
const fields = {
  major: 1,
  npm: "closed",
  kept: ["SHOP.md", "apps/one/custom/"],
  left_out: ["tools/", "**/*.test.ts"],
  scripts: ["dev"],
};

test("FRLS-0002 a form with a fault is refused by the name of the field", () => {
  const rows: [field: string, change: Record<string, unknown>][] = [
    ["colour", { colour: "red" }],
    ["constructor", { constructor: 1 }],
    // A field without a value is not written at all.
    ...Object.keys(fields).map((field): [string, Record<string, unknown>] => [
      field,
      { [field]: undefined },
    ]),
    ["major", { major: "1" }],
    ["major", { major: 0 }],
    ["major", { major: 1.5 }],
    ["npm", { npm: true }],
    ["npm", { npm: "ajar" }],
    ["kept", { kept: "SHOP.md" }],
    ["left_out", { left_out: [1] }],
    ["scripts", { scripts: { dev: true } }],
    // A path that is none.
    ["kept", { kept: [""] }],
    ["kept", { kept: ["/SHOP.md"] }],
    ["kept", { kept: ["apps/../SHOP.md"] }],
    ["left_out", { left_out: [""] }],
    ["left_out", { left_out: ["/tools/"] }],
    ["left_out", { left_out: ["tools/.."] }],
    ["left_out", { left_out: ["!"] }],
    ["left_out", { left_out: ["!/SHOP.md"] }],
    ["left_out", { left_out: ["!../SHOP.md"] }],
    ["left_out", { left_out: ["**/../"] }],
    // An entry of another form.
    ["kept", { kept: ["**/browser/"] }],
    ["kept", { kept: ["**/*.test.ts"] }],
    ["kept", { kept: ["!SHOP.md"] }],
    ["kept", { kept: ["./SHOP.md"] }],

    ["left_out", { left_out: ["*.md"] }],
    ["left_out", { left_out: ["apps/*/browser/"] }],
    ["left_out", { left_out: ["**/SHOP.md"] }],
    ["left_out", { left_out: ["**/one/browser/"] }],
    ["left_out", { left_out: ["**/*"] }],
    ["left_out", { left_out: ["tools//one.ts"] }],
    ["left_out", { left_out: ["!tools/"] }],
    ["left_out", { left_out: ["!**/*.test.ts"] }],
    // A place that is both kept and left out.
    ["left_out", { left_out: ["SHOP.md"] }],
    ["left_out", { left_out: ["apps/one/custom/"] }],
    ["left_out", { left_out: ["apps/"] }],
    ["left_out", { left_out: ["**/custom/"] }],
    ["left_out", { left_out: ["**/one/"] }],
    ["left_out", { left_out: ["**/*.md"] }],
  ];
  for (const [field, change] of rows) {
    assert.throws(
      () => readForm(JSON.stringify({ ...fields, ...change })),
      (error: Error) => error.message.startsWith(`${field}: `),
      `${field} ${JSON.stringify(change)}`,
    );
  }
  assert.throws(() => readForm("[]"), /no object/);

  // An entry for some files in a kept folder is no fault, and neither is a kept file that is taken back in.
  for (const change of [
    {},
    { left_out: ["**/*.test.ts", "apps/one/custom/old/"] },
    { left_out: ["**/*.md", "!SHOP.md"] },
  ])
    assert.deepEqual(readForm(JSON.stringify({ ...fields, ...change })), {
      ...fields,
      ...change,
    });
  assert.deepEqual(readForm(own), JSON.parse(own));
});

test("FRLS-0003 a release holds every file of the commit that the form does not leave out", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "frame-form-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: folder,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Author",
        GIT_AUTHOR_EMAIL: "author@frame.example",
        GIT_COMMITTER_NAME: "Committer",
        GIT_COMMITTER_EMAIL: "committer@frame.example",
      },
    }).trim();
  const write = (path: string, text = path) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  };
  const commit = () => {
    git("add", "--all");
    git("commit", "--quiet", "--message=one");
    return git("rev-parse", "HEAD");
  };

  const form = readForm(
    JSON.stringify({
      ...fields,
      left_out: [
        // Taken back in also when it stands before the entry that leaves it out.
        "!tools/check.mjs",
        "tools/",
        "**/browser/",
        "**/*.test.ts",
        "tsconfig.json",
      ],
    }),
  );
  git("init", "--quiet");
  for (const path of [
    "tools/one.ts",
    "tools/below/check.mjs",
    "browser/one.ts",
    "apps/one/browser/below/one.ts",
    "one.test.ts",
    "apps/one/page.test.ts",
    "tsconfig.json",
  ])
    write(path);
  const held = [
    "apps/one/browser.ts",
    "apps/one/browsers/one.ts",
    // Git writes this one in quotes unless it is asked not to.
    'apps/one/custom/"größe".ts',
    "apps/one/page.test.tsx",
    "apps/one/test.ts",
    "apps/one/tools/one.ts",
    "apps/one/tsconfig.json",
    "tools.md",
    "tools/check.mjs",
    "tsconfig.json.md",
  ];
  for (const path of held) write(path);
  const first = commit();
  const files = heldFiles(form, first, folder);
  const paths = (from: typeof files) => from.map(({ path }) => path).sort();
  assert.deepEqual(paths(files), [...held].sort());
  assert.deepEqual(
    files.find(({ path }) => path === "tools/check.mjs"),
    {
      path: "tools/check.mjs",
      mode: "100644",
      object: git("rev-parse", "HEAD:tools/check.mjs"),
    },
  );
  // From a folder below it gives the same.
  assert.deepEqual(heldFiles(form, first, join(folder, "apps")), files);

  write("NEW.md");
  const second = commit();
  const withNew = heldFiles(form, second, folder);
  assert.deepEqual(paths(withNew), ["NEW.md", ...held].sort());
  assert.deepEqual(
    heldFiles(
      { ...form, left_out: [...form.left_out, "NEW.md"] },
      second,
      folder,
    ),
    files,
  );

  // What is not committed is not seen, staged or not.
  write("staged.md");
  git("add", "staged.md");
  write("NEW.md", "changed");
  rmSync(join(folder, "tools.md"));
  assert.deepEqual(heldFiles(form, second, folder), withNew);
});

test("FRLS-0004 a file in a place of the merchant is theirs, and a neighbour with a similar name is not", () => {
  const form = readForm(own);
  for (const [path, theirs] of [
    ["apps/dashboard/src/custom/orders/page.ts", true],
    ["SHOP.md", true],
    ["apps/storefront/src/app/(custom)/page.tsx", true],
    ["apps/dashboard/src/custom-old/page.ts", false],
    ["SHOP.md.txt", false],
    ["apps/dashboard/SHOP.md", false],
    ["apps/storefront/src/app/custom/page.tsx", false],
  ] as const)
    assert.equal(isKept(form, path), theirs, path);
});
