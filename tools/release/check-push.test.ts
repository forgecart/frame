import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

const ROOT = join(import.meta.dirname, "../..");

// Each of these is put together here, so that this file does not hold the form it speaks of.
const KEY = "AK" + "IA" + "ABCDEFGHIJKLMNOP";
const CLAUDE = ["noreply", "anthropic.com"].join("@");
const HIDDEN = ["12+one[bot]", "users.noreply.github.com"].join("@");
const OTHER = ["one", "shop.example"].join("@");

/** An expression of a private list that finds every address. */
const ADDRESSES = "[a-z0-9.+-]+@[a-z0-9-]+\\.[a-z.]+";

/** An empty repository as the other side, and a small one with the hook turned on and its three files in the first commit. */
function twoRepositories(t: TestContext, list = "harbour\n") {
  const folder = mkdtempSync(join(tmpdir(), "frame-push-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const other = join(folder, "other.git");
  const own = join(folder, "own");
  const words = join(folder, "words.txt");
  writeFileSync(words, list);
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
    ),
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "One",
    GIT_AUTHOR_EMAIL: "one@frame.example",
    GIT_COMMITTER_NAME: "One",
    GIT_COMMITTER_EMAIL: "one@frame.example",
    FRAME_PRIVATE_WORDS: words,
  };
  const gitIn = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" });
  const git = (...args: string[]) => gitIn(own, ...args).trim();
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(own, path)), { recursive: true });
    writeFileSync(join(own, path), text);
  };
  /** Commits everything that stands in the folder and gives the first 12 digits of the commit. */
  const commit = (message: string) => {
    git("add", "--all");
    git("commit", "--quiet", "--allow-empty", "--message", message);
    return git("rev-parse", "HEAD").slice(0, 12);
  };
  const push = (args: string[], changed: NodeJS.ProcessEnv = {}) => {
    const { status, stdout, stderr } = spawnSync(
      "git",
      ["push", "other", ...args],
      { cwd: own, env: { ...env, ...changed }, encoding: "utf8" },
    );
    return { status, output: stdout + stderr };
  };
  /** The branches and tags that the other side has. */
  const arrived = () =>
    gitIn(other, "for-each-ref", "--format=%(refname)")
      .split("\n")
      .filter(Boolean);

  gitIn(folder, "init", "--quiet", "--bare", other);
  gitIn(folder, "init", "--quiet", "--initial-branch=main", own);
  git("remote", "add", "other", other);
  git("config", "core.hooksPath", "tools/hooks");
  for (const path of ["tools/release", "tools/hooks"])
    mkdirSync(join(own, path), { recursive: true });
  for (const path of ["tools/release/check-push.ts", "tools/check-public.mjs"])
    copyFileSync(join(ROOT, path), join(own, path));
  writeFileSync(
    join(own, "tools/hooks/pre-push"),
    readFileSync(join(ROOT, "tools/hooks/pre-push")),
    { mode: 0o755 },
  );
  return { folder, other, gitIn, git, write, commit, push, arrived };
}

test("FRLS-0050 a key that one commit brings and a later one takes out again stops the push", (t) => {
  const { git, write, commit, push, arrived } = twoRepositories(t);
  write("apps/one.ts", `const key = "${KEY}";\n`);
  const first = commit("feat: one");
  git("rm", "--quiet", "apps/one.ts");
  const second = commit("fix: take one out");

  const { status, output } = push(["main"]);
  assert.notEqual(status, 0);
  assert.match(
    output,
    new RegExp(`^${first} apps/one\\.ts:1: a key of Amazon$`, "m"),
  );
  assert.match(output, /the commit has to be made anew/);
  assert.ok(!output.includes(KEY));
  assert.ok(!output.includes(second));
  assert.deepEqual(arrived(), []);
});

type Repositories = ReturnType<typeof twoRepositories>;

/** Where a private word can stand: what brings it there, what is pushed, and the place that the output names. */
const places: {
  what: string;
  make: (repositories: Repositories) => void;
  pushed?: string;
  place: RegExp;
  list?: string;
  word?: string;
}[] = [
  {
    what: "in a file",
    make: ({ write, commit }) => {
      write("apps/one.ts", "// the Harbour\n");
      commit("feat: one");
    },
    place: /^[0-9a-f]{12} apps\/one\.ts:1: a private word$/m,
  },
  {
    what: "in the name of a file",
    make: ({ write, commit }) => {
      write("apps/harbour/one.ts", "const a = 1;\n");
      commit("feat: one");
    },
    place: /^[0-9a-f]{12} apps\/…\/one\.ts: a private word in its name$/m,
  },
  {
    what: "in a message",
    make: ({ commit }) => {
      commit("feat: one\n\nfor the harbour");
    },
    place: /^[0-9a-f]{12} the message:3: a private word$/m,
  },
  {
    what: "in the message of a tag",
    make: ({ commit, git }) => {
      commit("feat: one");
      git("tag", "--annotate", "--message", "for the harbour", "v1");
    },
    pushed: "v1",
    place: /^[0-9a-f]{12} the message of the tag:1: a private word$/m,
  },
  {
    what: "in the name of a branch",
    make: ({ commit }) => {
      commit("feat: one");
    },
    pushed: "main:refs/heads/harbour",
    place: /^the name of the branch or tag:1: a private word$/m,
  },
  {
    what: "in a file that only a merge changed",
    make: ({ write, commit, git }) => {
      write("apps/one.ts", "const a = 1;\n");
      commit("feat: one");
      git("switch", "--quiet", "--create", "side");
      write("apps/two.ts", "const b = 2;\n");
      commit("feat: two");
      git("switch", "--quiet", "main");
      write("apps/three.ts", "const c = 3;\n");
      commit("feat: three");
      git("merge", "--quiet", "--no-commit", "side");
      write("apps/one.ts", "const a = 1; // the harbour\n");
      commit("chore: bring both together");
    },
    place: /^[0-9a-f]{12} apps\/one\.ts:1: a private word$/m,
  },
  {
    what: "as another address in a line Co-authored-by:",
    make: ({ commit }) => {
      commit(`feat: one\n\nCo-authored-by: One <${OTHER}>`);
    },
    place: /^[0-9a-f]{12} the message:3: a private word$/m,
    list: ADDRESSES,
    word: OTHER,
  },
  {
    what: "as a public address in any other line",
    make: ({ commit }) => {
      commit(`feat: one\n\nwritten with ${CLAUDE}`);
    },
    place: /^[0-9a-f]{12} the message:3: a private word$/m,
    list: ADDRESSES,
    word: CLAUDE,
  },
];

test("FRLS-0051 a private word in a file, a message, a tag or a name stops the push and is not written", async (t) => {
  for (const {
    what,
    make,
    pushed = "main",
    place,
    list,
    word = "harbour",
  } of places)
    await t.test(what, (t) => {
      const repositories = twoRepositories(t, list);
      make(repositories);
      const { status, output } = repositories.push([pushed]);
      assert.notEqual(status, 0);
      assert.match(output, place);
      assert.ok(!output.toLowerCase().includes(word));
      assert.deepEqual(repositories.arrived(), []);
    });
});

test("FRLS-0052 without the list of private words nothing is pushed", (t) => {
  const { folder, commit, push, arrived } = twoRepositories(t);
  commit("feat: one");
  const remarks = join(folder, "remarks.txt");
  writeFileSync(remarks, "# only a remark\n\n");
  for (const list of [undefined, "", join(folder, "none.txt"), remarks]) {
    const { status, output } = push(["main"], { FRAME_PRIVATE_WORDS: list });
    assert.notEqual(status, 0);
    assert.match(output, /FRAME_PRIVATE_WORDS/);
    assert.doesNotMatch(output, /^ +at |Error|ENOENT|Node\.js/m);
    assert.deepEqual(arrived(), []);
  }
});

test("FRLS-0053 a push without a find arrives, and only its new commits are read", (t) => {
  const { other, gitIn, write, commit, push, arrived } = twoRepositories(
    t,
    `harbour\n${ADDRESSES}\n`,
  );
  commit("feat: one");
  // Larger than what Node takes from another program unless it is told to.
  write("apps/long.txt", `${"a".repeat(79)}\n`.repeat(20_000));
  commit(
    [
      "feat: two",
      "",
      `Co-authored-by: Claude <${CLAUDE}>`,
      `Co-Authored-By: Claude <${CLAUDE}>`,
      `Co-authored-by: One <${HIDDEN}>`,
      `Co-Authored-By: One <${HIDDEN}>`,
    ].join("\n"),
  );
  const first = push(["main"]);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /^2 commits, nothing in them/m);
  assert.deepEqual(arrived(), ["refs/heads/main"]);

  const last = commit("feat: three");
  const second = push(["main"]);
  assert.equal(second.status, 0, second.output);
  assert.match(second.output, /^1 commits, nothing in them/m);
  assert.ok(gitIn(other, "rev-parse", "main").startsWith(last));

  gitIn(other, "branch", "harbour", "main");
  const away = push(["--delete", "harbour"]);
  assert.equal(away.status, 0, away.output);
  assert.deepEqual(arrived(), ["refs/heads/main"]);
});
