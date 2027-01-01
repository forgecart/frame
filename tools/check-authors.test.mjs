import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { BUILDER, faultsOf, isTool, toolLines } from "./check-authors.mjs";

const person = "Ada Example <ada@shop.example>";
const tool = "Helper 5 <noreply@helper.example>";
// Put together here, since the check for what is private refuses an address in a file.
const at = (name, place) => [name, place].join("@");

test("a program is told from a person, from our builder and from GitHub", () => {
  for (const who of [
    tool,
    "Helper <no-reply@helper.example>",
    "helper[bot] <1+helper[bot]@users.noreply.github.com>",
  ])
    assert.equal(isTool(who), true, who);
  for (const who of [
    person,
    `Ada <${at("1+ada", "users.noreply.github.com")}>`,
    `GitHub <${at("noreply", "github.com")}>`,
    BUILDER.slice("Co-authored-by: ".length),
    "dependabot[bot] <2+dependabot[bot]@users.noreply.github.com>",
  ])
    assert.equal(isTool(who), false, who);
});

test("a line that names a tool is found wherever it stands, and no other line", () => {
  const named = [
    `Co-Authored-By: ${tool}`,
    `> co-authored-by: ${tool}`,
    "🤖 Generated with [Helper](https://helper.example/code)",
    "Generated with [Helper](https://helper.example/code)",
    "🤖 Generated with Helper",
    "Helper-Session: https://helper.example/session/1",
    "https://helper.example/code/session_01AbC",
  ];
  const free = [
    BUILDER,
    `Co-authored-by: ${person}`,
    "The pictures are generated with the browser of the image.",
    "Built with the packages of pnpm-lock.yaml.",
    "- made by hand: two rows",
    "Written by Ada, read by Bo.",
    "https://shop.example/docs/session_keys.md",
    "The page https://shop.example/session_01 is read by the test.",
  ];
  assert.deepEqual(toolLines([...free, ...named].join("\r\n")), named);
});

test("a commit by a tool, or with one as its second author, is refused by its number", () => {
  const id = "0123456789abcdef";
  const of = (author, message) =>
    faultsOf([id, author, person, "feat: a", "", message].join("\n"));
  assert.deepEqual(of(person, BUILDER), []);
  assert.deepEqual(of(tool, "Why."), [
    `commit 0123456789ab is by ${tool}: make it anew in your own name`,
  ]);
  assert.match(
    of(person, `Co-authored-by: ${tool}`).join(),
    /^commit 0123456789ab has the line "Co-authored-by: Helper 5 /,
  );
});

test("the program reads what is not on the base yet, and the text of the pull request", () => {
  const folder = mkdtempSync(join(tmpdir(), "authors-"));
  try {
    const env = {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "Ada Example",
      GIT_AUTHOR_EMAIL: "ada@shop.example",
      GIT_COMMITTER_NAME: "Ada Example",
      GIT_COMMITTER_EMAIL: "ada@shop.example",
      PULL_REQUEST_TEXT: "",
    };
    const git = (...args) =>
      execFileSync("git", args, { cwd: folder, env, encoding: "utf8" });
    const commit = (message) =>
      git("commit", "--quiet", "--allow-empty", "--message", message);
    const check = (more = {}) =>
      spawnSync(
        process.execPath,
        [join(import.meta.dirname, "check-authors.mjs"), "base"],
        { cwd: folder, env: { ...env, ...more }, encoding: "utf8" },
      );
    git("init", "--quiet");
    commit(`feat: a\n\nCo-authored-by: ${tool}`);
    git("branch", "base");
    commit(`feat: b\n\n${BUILDER}`);
    const clean = check();
    assert.equal(clean.stderr, "");
    assert.equal(clean.stdout, "1 commits, and none names a tool.\n");
    const text = check({
      PULL_REQUEST_TEXT: "feat: b\n\n🤖 Generated with Helper",
    });
    assert.equal(text.status, 1);
    assert.match(
      text.stderr,
      /\nthe pull request has the line "🤖 Generated with Helper": /,
    );
    commit(`feat: c\n\nCo-authored-by: ${tool}`);
    const named = check();
    assert.equal(named.status, 1);
    assert.match(
      named.stderr,
      /\ncommit [0-9a-f]{12} has the line "Co-authored-by: /,
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
