import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

const program = join(import.meta.dirname, "check-release.mjs");

const NOT_LOOKED_AT = "The signature was not looked at: no key was named.";

/** The files of the small release beside the program itself. */
const FILES = {
  "README.md": "# A shop\n",
  "SHOP.md": "What is special here\n",
  ".env.example": "ENGINE_URL=https://example.com\n",
  ".forgecart/live-version.json": '{"version": 1}\n',
  "apps/dashboard/src/a.ts": "export const a = 1;\n",
  "apps/dashboard/src/custom/README.md": "Your own pages\n",
  "packages/ui/out/shape.ts": "export const shape = 1;\n",
  "release/notes.md": "The first release\n",
};
const KEPT = ["SHOP.md", "apps/dashboard/src/custom/README.md"];

type Entry = { path: unknown; sha256: string; bytes: number; kept: boolean };
type List = {
  release: string;
  sdk: string;
  places: string[];
  files: Entry[];
};

function write(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function entryOf(path: string, bytes: Buffer): Entry {
  return {
    path,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
    kept: KEPT.includes(path),
  };
}

/** A package with its list, its signature and the key to it, and a project made from it, in a folder of their own. */
function makeRelease(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "frame-release-"));
  t.after(() => rmSync(root, { recursive: true }));
  const folder = join(root, "package");
  for (const [path, text] of Object.entries(FILES))
    write(join(folder, path), text);
  mkdirSync(join(folder, "tools"));
  copyFileSync(program, join(folder, "tools/check-release.mjs"));
  const project = join(root, "project");
  cpSync(folder, project, { recursive: true });
  rmSync(join(project, "release"), { recursive: true });

  const list: List = {
    release: "1.20270112093005.0",
    sdk: "",
    places: ["SHOP.md", "apps/dashboard/src/custom/"],
    files: [...Object.keys(FILES), "tools/check-release.mjs"].map((path) =>
      entryOf(path, readFileSync(join(folder, path))),
    ),
  };
  const listPath = join(folder, "release/files.json");
  const bytes = Buffer.from(JSON.stringify(list));
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  writeFileSync(listPath, bytes);
  writeFileSync(
    `${listPath}.sig`,
    `${sign(null, bytes, privateKey).toString("base64")}\n`,
  );
  const keyPath = join(root, "release.pub");
  writeFileSync(keyPath, publicKey.export({ type: "spki", format: "pem" }));
  return { root, folder, project, list, listPath, keyPath };
}

function runProgram(path: string, ...words: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [path, ...words],
    { encoding: "utf8" },
  );
  return { status, stderr, lines: stdout.trimEnd().split("\n"), stdout };
}

const run = (...words: string[]) => runProgram(program, ...words);

/** Nothing was compared, and one sentence says why. */
function assertRefused(
  { status, stdout, stderr }: ReturnType<typeof runProgram>,
  why: RegExp,
) {
  assert.equal(status, 2, stderr);
  assert.equal(stdout, "");
  assert.match(stderr, /^[^\n]+\n$/);
  assert.match(stderr, why);
  assert.doesNotMatch(stderr, /Error|node:|^\s+at /);
}

test("FRLS-0040 a project as it was released shows no difference, also with its packages, builds, settings and history", (t) => {
  const { folder, project, listPath } = makeRelease(t);
  const asReleased = {
    status: 0,
    stderr: "",
    lines: [
      "Release 1.20270112093005.0",
      NOT_LOOKED_AT,
      "8 files fit, 0 differ, 0 are yours.",
    ],
  };
  const look = (path: string, ...words: string[]) => {
    const { status, stderr, lines } = runProgram(path, ...words);
    return { status, stderr, lines };
  };
  assert.deepEqual(look(program, project, "--list", listPath), asReleased);
  // The program of the package knows its own list.
  assert.deepEqual(
    look(join(folder, "tools/check-release.mjs"), project),
    asReleased,
  );

  for (const name of [
    ".git",
    "node_modules",
    ".pnpm-store",
    ".next",
    ".nx",
    "out",
    "dist",
    "coverage",
    "test-results",
    ".logs",
    ".trial",
    ".forgecart",
    ".idea",
    ".vscode",
  ])
    for (const place of ["", "apps/dashboard", "packages/ui"])
      write(join(project, place, name, "deeper/one.ts"), "one");
  for (const name of [
    ".DS_Store",
    ".env",
    ".env.local",
    "one.tsbuildinfo",
    "next-env.d.ts",
    "dev.log",
  ])
    for (const place of ["", "apps/dashboard"])
      write(join(project, place, name), "one");
  write(join(project, "frame-release.json"), "{}");
  write(join(project, "release/changes/one.md"), "one");
  write(join(project, ".forgecart/live-version.json"), '{"version": 27}\n');
  assert.deepEqual(look(program, project, "--list", listPath), asReleased);
});

test("FRLS-0041 each file that differs is named, and what the merchant changed in their own places is told apart", (t) => {
  const { root, project, listPath } = makeRelease(t);
  const other = join(root, "other");
  cpSync(project, other, { recursive: true });

  write(join(project, "README.md"), "# A shOp\n");
  rmSync(join(project, "apps/dashboard/src/a.ts"));
  write(join(project, "new.ts"), "new");
  write(join(project, "packages/ui/out/shape.ts"), "export const shape = 2;\n");
  rmSync(join(project, ".forgecart/live-version.json"));
  // These two are passed over in the top folder alone.
  write(join(project, "apps/frame-release.json"), "{}");
  write(join(project, "apps/release/one.ts"), "one");
  const different = run(project, "--list", listPath);
  assert.deepEqual(different.lines.slice(2), [
    "changed: README.md",
    "changed: packages/ui/out/shape.ts",
    "missing: .forgecart/live-version.json",
    "missing: apps/dashboard/src/a.ts",
    "added: apps/frame-release.json",
    "added: apps/release/one.ts",
    "added: new.ts",
    "4 files fit, 7 differ, 0 are yours.",
  ]);
  assert.equal(different.status, 1);

  write(join(other, "SHOP.md"), "Something else\n");
  write(join(other, "apps/dashboard/src/custom/orders/page.ts"), "page");
  rmSync(join(other, "apps/dashboard/src/custom/README.md"));
  const own = run(other, "--list", listPath);
  assert.deepEqual(own.lines.slice(2), [
    "yours, changed: SHOP.md",
    "yours, missing: apps/dashboard/src/custom/README.md",
    "yours, added: apps/dashboard/src/custom/orders/page.ts",
    "6 files fit, 0 differ, 3 are yours.",
  ]);
  assert.equal(own.status, 0);
});

test("FRLS-0042 a list that was changed or signed with another key is refused, and nothing is compared after that", (t) => {
  const { root, project, listPath, keyPath } = makeRelease(t);
  const look = (key = keyPath) =>
    run(project, "--list", listPath, "--key", key);

  const whole = look();
  assert.equal(whole.status, 0, whole.stderr);
  assert.equal(whole.lines[1], "The signature fits the key.");

  write(join(project, "README.md"), "# A shOp\n");
  assert.equal(look().status, 1);

  const list = readFileSync(listPath, "utf8");
  writeFileSync(listPath, list.replace("SHOP.md", "SHIP.md"));
  assertRefused(look(), /does not fit/);
  // The signature comes before the form of the list.
  writeFileSync(listPath, "no list");
  assertRefused(look(), /does not fit/);
  writeFileSync(listPath, list);

  const signature = readFileSync(`${listPath}.sig`, "utf8");
  writeFileSync(
    `${listPath}.sig`,
    (signature.startsWith("A") ? "B" : "A") + signature.slice(1),
  );
  assertRefused(look(), /does not fit/);
  // Node alone would read the right 64 bytes out of this.
  writeFileSync(`${listPath}.sig`, `!${signature}`);
  assertRefused(look(), /is not one line of base64/);
  rmSync(`${listPath}.sig`);
  assertRefused(look(), /There is no signature/);

  const unsigned = run(project, "--list", listPath);
  assert.equal(unsigned.status, 1);
  assert.equal(unsigned.lines[1], NOT_LOOKED_AT);
  assert.equal(unsigned.lines[2], "changed: README.md");
  writeFileSync(`${listPath}.sig`, signature);

  const otherKey = join(root, "other.pub");
  const writeKey = (key: string | Buffer) => {
    writeFileSync(otherKey, key);
    return otherKey;
  };
  const pair = generateKeyPairSync("ed25519");
  assertRefused(
    look(writeKey(pair.publicKey.export({ type: "spki", format: "pem" }))),
    /does not fit/,
  );
  const ofAnotherKind = generateKeyPairSync("ec", { namedCurve: "P-256" });
  for (const key of [
    ofAnotherKind.publicKey.export({ type: "spki", format: "pem" }),
    pair.privateKey.export({ type: "pkcs8", format: "pem" }),
    "no key",
  ])
    assertRefused(look(writeKey(key)), /is no public key of the kind ed25519/);
  assertRefused(look(join(root, "none.pub")), /There is no key/);
});

test("FRLS-0043 a package is whole only with every file of its list and no other", (t) => {
  const { folder, keyPath } = makeRelease(t);
  /** The program in the package and the one of this repository say the same about it. */
  const look = () => {
    const own = runProgram(
      join(folder, "tools/check-release.mjs"),
      "--package",
      "--key",
      keyPath,
    );
    assert.deepEqual(run(folder, "--package", "--key", keyPath), own);
    return { status: own.status, lines: own.lines.slice(2) };
  };
  const whole = {
    status: 0,
    lines: ["9 files fit, 0 differ, 0 are yours."],
  };
  assert.deepEqual(look(), whole);

  for (const path of [
    "README.md",
    "SHOP.md",
    "release/notes.md",
    ".forgecart/live-version.json",
  ]) {
    const file = join(folder, path);
    const text = readFileSync(file, "utf8");
    writeFileSync(file, `X${text.slice(1)}`);
    assert.deepEqual(look(), {
      status: 1,
      lines: [`changed: ${path}`, "8 files fit, 1 differ, 0 are yours."],
    });
    rmSync(file);
    assert.deepEqual(look(), {
      status: 1,
      lines: [`missing: ${path}`, "8 files fit, 1 differ, 0 are yours."],
    });
    writeFileSync(file, text);
  }
  for (const path of [
    "new.ts",
    "apps/dashboard/src/custom/page.ts",
    "release/more.md",
    "node_modules/one.js",
    "dev.log",
  ]) {
    write(join(folder, path), "one");
    assert.deepEqual(look(), {
      status: 1,
      lines: [`added: ${path}`, "9 files fit, 1 differ, 0 are yours."],
    });
    rmSync(join(folder, path));
  }
  assert.deepEqual(look(), whole);
});

test("FRLS-0044 no path and no link leads out of the folder, and a list that cannot be read ends with a sentence", (t) => {
  const { root, project, list, listPath } = makeRelease(t);
  const look = () => run(project, "--list", listPath);
  const secret = Buffer.from("outside");
  writeFileSync(join(root, "x"), secret);

  const first = list.files[0]!;
  const withFile = (entry: object) => ({
    ...list,
    files: [...list.files, entry],
  });
  const outside = (path: string) => withFile(entryOf(path, secret));
  for (const [changed, why] of [
    ...[
      "../x",
      join(root, "x"),
      "apps/../../x",
      "",
      "./x",
      "apps//x",
      "apps/",
      "apps\\x",
    ].map((path) => [outside(path), /names a file that is no path/] as const),
    ...["../", "/", "", "apps//", "/apps/", "a\\b"].map(
      (place) =>
        [
          { ...list, places: [place] },
          /names a place that is no path/,
        ] as const,
    ),
    [withFile(first), /names README\.md twice/],
    [withFile({ ...first, path: "b", sha256: "AB" }), /of another form at b/],
    [withFile({ ...first, path: "b", bytes: -1 }), /of another form at b/],
    [withFile({ ...first, path: "b", kept: "no" }), /of another form at b/],
    [withFile({ ...first, path: 1 }), /names a file that is no path/],
    [{ ...list, files: {} }, /does not have the form/],
    [null, /does not have the form/],
  ] as const) {
    writeFileSync(listPath, JSON.stringify(changed));
    assertRefused(look(), why);
  }
  writeFileSync(listPath, "README.md");
  assertRefused(look(), /is no JSON/);
  rmSync(listPath);
  assertRefused(look(), /There is no list at .* --list/);
  writeFileSync(listPath, JSON.stringify(list));

  assertRefused(
    run(join(root, "none"), "--list", listPath),
    /There is no folder/,
  );
  assertRefused(run(join(root, "x"), "--list", listPath), /is no folder/);
  for (const words of [
    [],
    [project, root],
    [project, "--unknown"],
    [project, "--list"],
  ])
    assertRefused(
      run(...words),
      /node tools\/check-release\.mjs \[<folder>\] \[--list <files\.json>\] \[--key <key\.pub>\] \[--package\]$/m,
    );

  // The same bytes stand behind both links, and neither is followed.
  const moved = join(root, "moved");
  mkdirSync(moved);
  renameSync(join(project, "README.md"), join(moved, "README.md"));
  symlinkSync(join(moved, "README.md"), join(project, "README.md"));
  renameSync(join(project, "packages"), join(moved, "packages"));
  symlinkSync(join(moved, "packages"), join(project, "packages"));
  const linked = look();
  assert.deepEqual(linked.lines.slice(2), [
    "changed: README.md",
    "missing: packages/ui/out/shape.ts",
    "added: packages",
    "6 files fit, 3 differ, 0 are yours.",
  ]);
  assert.equal(linked.status, 1);

  // A name with a new line in it cannot write a line of the answer.
  appendFileSync(join(project, "a\n9 files fit"), "");
  assert.ok(look().lines.includes("added: a\\u000a9 files fit"));
});
