import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";

import { check } from "prettier";

import { isHeld, readForm } from "./form.ts";
import { dependencyFaults, packageOf, sdkOf } from "./project.ts";

const repository = join(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(join(repository, path), "utf8");

const form = readForm(read("release/form.json"));
const own = read("package.json");
const NUMBER = "1.20270112093005.0";

test("FRLS-0023 the package.json of a release has its name and number, and the packages of the commit", async () => {
  const text = packageOf(own, NUMBER, form);
  const before = JSON.parse(own);
  const after = JSON.parse(text);
  assert.equal(after.name, "@forgecart/frame");
  assert.equal(after.version, NUMBER);
  assert.deepEqual(after.repository, {
    type: "git",
    url: "git+https://github.com/forgecart/frame.git",
  });
  assert.equal(Object.hasOwn(after, "private"), false);

  const names = Object.keys(after.scripts);
  assert.deepEqual(names.toSorted(), [
    "build",
    "dev",
    "format",
    "format:check",
    "lint",
    "test",
    "types",
  ]);
  assert.deepEqual(
    names,
    Object.keys(before.scripts).filter((name) => names.includes(name)),
  );
  for (const name of names)
    assert.equal(after.scripts[name], before.scripts[name], name);

  for (const field of [
    "packageManager",
    "engines",
    "license",
    "devDependencies",
  ]) {
    assert.ok(before[field], field);
    assert.deepEqual(after[field], before[field], field);
  }
  // What no line of the program names stays too.
  const other = JSON.parse(
    packageOf(JSON.stringify({ ...before, sideEffects: false }), NUMBER, form),
  );
  assert.equal(other.sideEffects, false);

  assert.equal(await check(text, { filepath: "package.json" }), true);
  assert.match(text, /\}\n$/);

  assert.throws(
    () => packageOf(own, NUMBER, { ...form, scripts: ["dev", "fly"] }),
    /"fly"/,
  );
});

test("a command that a project keeps names no file that a release leaves out", () => {
  /** The words of a command that a project does not have. */
  const missing = (command: string) =>
    command
      .split(/[\s"']+/)
      .filter(Boolean)
      .filter(
        (word) =>
          // At the top it reads the `tsconfig.json` there, which a release leaves out.
          word === "tsc" ||
          !isHeld(form, word) ||
          !isHeld(form, `${word.replace(/\/$/, "")}/`),
      );
  const { scripts } = JSON.parse(packageOf(own, NUMBER, form));
  for (const [name, command] of Object.entries<string>(scripts))
    assert.deepEqual(missing(command), [], name);

  for (const [command, words] of [
    [
      "nx run-many --targets=lint && oxlint --deny-warnings tools playwright.config.ts",
      ["tools", "playwright.config.ts"],
    ],
    ["nx run-many --targets=types && tsc", ["tsc"]],
    [
      'nx run-many --targets=test && node --test "tools/**/*.test.{mjs,ts}"',
      ["tools/**/*.test.{mjs,ts}"],
    ],
  ] as const)
    assert.deepEqual(missing(command), words);
});

test("FRLS-0024 a release names the one exact number of the SDK, or none", () => {
  const sdk = "@forgecart/sdk";
  const one = "apps/one/package.json";
  const two = "packages/two/package.json";
  const files = (first: object, second: object = {}) =>
    new Map([
      [one, JSON.stringify(first)],
      [two, JSON.stringify(second)],
    ]);
  const named = (value: string) => ({ dependencies: { [sdk]: value } });

  assert.equal(sdkOf(new Map()), "");
  assert.equal(sdkOf(files({}, { dependencies: { next: "^1.2.3" } })), "");
  assert.equal(sdkOf(files({}, named("2.3.4"))), "2.3.4");
  assert.equal(sdkOf(files(named("2.3.4"), named("2.3.4"))), "2.3.4");
  assert.equal(sdkOf(files({}, named("2.3.4-rc.1"))), "2.3.4-rc.1");

  const refuses = (from: Map<string, string>, ...paths: string[]) =>
    assert.throws(
      () => sdkOf(from),
      (error: Error) => paths.every((path) => error.message.includes(path)),
    );
  refuses(files(named("2.3.4"), named("2.3.5")), one, two);
  refuses(files(named("^2.3.4")), one);
  refuses(files(named("2.3.4"), named("^2.3.4")), two);
  for (const field of [
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ])
    refuses(files(named("2.3.4"), { [field]: { [sdk]: "2.3.5" } }), one, two);

  // A range may stand in `peerDependencies`, and it is no second number.
  assert.equal(
    sdkOf(files(named("2.3.4"), { peerDependencies: { [sdk]: "^2.0.0" } })),
    "2.3.4",
  );
});

test("each package has an exact number, and only a peer may have a range", () => {
  const faults = (field: string, value: string) =>
    dependencyFaults(
      "apps/one/package.json",
      JSON.stringify({ [field]: { "@one/part": value, next: "1.2.3" } }),
    );
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
  ]) {
    for (const value of ["^1.2.3", "1.x", "latest", "*"]) {
      const found = faults(field, value);
      assert.equal(found.length, 1, `${field} ${value}`);
      for (const part of ["apps/one/package.json", "@one/part", value])
        assert.ok(found[0].includes(part), `${found[0]} has no ${part}`);
    }
    for (const value of ["1.2.3", "1.2.3-rc.1", "workspace:*"])
      assert.deepEqual(faults(field, value), [], `${field} ${value}`);
  }
  assert.deepEqual(faults("peerDependencies", "^1.2.3 || 2.x"), []);

  // One text for each package, also when several are at fault.
  assert.equal(
    dependencyFaults(
      "package.json",
      JSON.stringify({
        dependencies: { one: "1", two: "~1.2.3" },
        devDependencies: { three: ">=1.2.3" },
      }),
    ).length,
    3,
  );

  // The files as they lie here, so that a change is seen before its commit.
  const held = execFileSync(
    "git",
    ["ls-files", "-z", "-c", "-o", "--exclude-standard"],
    { cwd: repository, encoding: "utf8" },
  )
    .split("\0")
    .filter(
      (path) =>
        basename(path) === "package.json" &&
        isHeld(form, path) &&
        existsSync(join(repository, path)),
    );
  assert.ok(held.includes("package.json"));
  assert.ok(held.includes("apps/dashboard/package.json"));
  for (const path of held)
    assert.deepEqual(dependencyFaults(path, read(path)), []);
});

test("pnpm check looks at the apps, the packages and this repository's own files", () => {
  const { scripts } = JSON.parse(own);
  const steps = scripts.check.split(" && ");
  const first = steps.indexOf("pnpm run lint");
  assert.deepEqual(steps.slice(first, first + 6), [
    "pnpm run lint",
    "pnpm run repository:lint",
    "pnpm run types",
    "pnpm run repository:types",
    "pnpm run test",
    "pnpm run repository:test",
  ]);
  assert.equal(steps.at(-1), "pnpm run browser");

  for (const name of ["lint", "types", "test"])
    assert.equal(scripts[name], `nx run-many --targets=${name}`);
  assert.equal(
    scripts["repository:lint"],
    "oxlint --deny-warnings tools playwright.config.ts",
  );
  assert.equal(scripts["repository:types"], "tsc");
  assert.equal(
    scripts["repository:test"],
    'node --test "tools/**/*.test.{mjs,ts}"',
  );
});
