import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { compare, majorOf, numberOf, timeOf } from "./number.ts";

test("FRLS-0001 a release is numbered by the UTC time of its commit, and the number gives the time back", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "frame-number-"));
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
        GIT_AUTHOR_DATE: "2026-12-31T08:00:00+01:00",
        GIT_COMMITTER_NAME: "Committer",
        GIT_COMMITTER_EMAIL: "committer@frame.example",
        GIT_COMMITTER_DATE: "2027-01-12T10:30:05+01:00",
      },
    });
  git("init", "--quiet");
  git("commit", "--quiet", "--allow-empty", "--message=one");
  const seconds = Number(git("show", "-s", "--format=%ct", "HEAD"));
  assert.equal(seconds, 1799746205);

  // The clock of the machine changes nothing: one is fourteen hours ahead of UTC, the other eight behind.
  const module = pathToFileURL(join(import.meta.dirname, "number.ts")).href;
  for (const TZ of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
    const printed: string = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { numberOf, timeOf } from ${JSON.stringify(module)};
        const number = numberOf(1, ${seconds});
        console.log(JSON.stringify([number, timeOf(number), new Date(0).getTimezoneOffset() === 0]));`,
      ],
      { encoding: "utf8", env: { ...process.env, TZ } },
    );
    assert.deepEqual(
      JSON.parse(printed),
      ["1.20270112093005.0", seconds, false],
      TZ,
    );
  }
  assert.equal(timeOf("1.20270112093005.0"), seconds);
  assert.equal(majorOf("10.20270112093005.0"), 10);

  assert.ok(compare("10.20270112093005.0", "9.20280112093005.0") > 0);
  assert.ok(compare("9.20280112093005.0", "10.20270112093005.0") < 0);
  assert.ok(compare("1.20270112093004.0", "1.20270112093005.0") < 0);
  assert.equal(compare("1.20270112093005.0", "1.20270112093005.0"), 0);

  for (const number of [
    "1.20271399000000.0",
    "1.20270229000000.0",
    "1.20270112240000.0",
    "1.20270112093005",
    "1.20270112093005.1",
    "0.20270112093005.0",
    "v1.20270112093005.0",
    "1.20270112093005.0\n",
    "",
  ]) {
    const refused = { message: /^This is no number of a release: / };
    assert.throws(() => timeOf(number), refused, number);
    assert.throws(() => majorOf(number), refused, number);
    assert.throws(() => compare(number, "1.20270112093005.0"), refused, number);
    assert.throws(() => compare("1.20270112093005.0", number), refused, number);
  }
  for (const [major, time] of [
    [0, seconds],
    [1.5, seconds],
    [1, NaN],
    [1, seconds + 0.5],
    [1, 253402300800],
  ])
    assert.throws(() => numberOf(major, time), Error, `${major} ${time}`);
});
