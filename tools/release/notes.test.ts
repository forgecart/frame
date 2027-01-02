import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { notesOf, releaseBefore } from "./notes.ts";

const LAST = "1.20270112093005.0";
const SAME_FIGURE = "1.20270202093005.0";
const NEXT = "2.20270202093005.0";

const formWith = (...leftOut: string[]) =>
  JSON.stringify({
    major: 1,
    npm: "closed",
    kept: [],
    left_out: ["release/", "tools/", ...leftOut],
    scripts: [],
  });

/** The text of a note with these lines beside the three that every note has. */
const note = (name: string, ...lines: string[]) =>
  [
    `what: What ${name} is.`,
    `why: Why ${name} is.`,
    `see: How to see ${name}.`,
    ...lines,
    "",
  ].join("\n");

/** A small repository with a form. `commit` writes files, or takes away those with null, and commits all there is. */
function repository(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), "frame-notes-"));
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
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  };
  const commit = (files: Record<string, string | null>) => {
    for (const [path, text] of Object.entries(files))
      if (text === null) rmSync(join(folder, path));
      else write(path, text);
    git("add", "--all");
    git("commit", "--quiet", "--message=one");
    return git("rev-parse", "HEAD");
  };
  git("init", "--quiet", "--initial-branch=main");
  write("release/form.json", formWith());
  return { folder, git, write, commit };
}

/** The line of a text that holds the counts. */
const countsIn = (notes: string) =>
  notes.split("\n").filter((line) => line.startsWith("Files: "));

test("FRLS-0026 the text of a release holds each note since the last one, security first, and none of an older release", (t) => {
  const { folder, git, write, commit } = repository(t);
  commit({ "release/changes/older.md": note("older") });
  git("tag", `v${LAST}`);
  // By their path these would come in another order.
  commit({ "release/changes/z.md": note("z", "", "Free text of z.") });
  commit({ "release/changes/a.md": "none: Only a comment changed.\n" });
  // One comes with a merge, and is on its own branch before the one that stands on the first line.
  git("switch", "--quiet", "--create=side");
  commit({
    "release/changes/c.md": note("c", "moved: tools/one.ts -> tools/two.ts"),
  });
  git("switch", "--quiet", "main");
  commit({ "release/changes/m.md": note("m", "security: yes") });
  git("merge", "--quiet", "--no-ff", "--message=two", "side");
  const last = git("rev-parse", "HEAD");
  // What is not committed is not seen.
  write("release/changes/z.md", note("never"));
  write("release/changes/new.md", note("never"));

  const { notes } = notesOf(folder, last, SAME_FIGURE);
  assert.equal(
    notes,
    `# ${SAME_FIGURE}

The release before is ${LAST}.

Files: 0 changed, 0 added, 0 moved, 0 gone.

## Security

### What m is.

- Why: Why m is.
- How to see whether it matters: How to see m.

## Changes

### What z is.

- Why: Why z is.
- How to see whether it matters: How to see z.

Free text of z.

### What c is.

- Why: Why c is.
- How to see whether it matters: How to see c.
- Moved: \`tools/one.ts\` -> \`tools/two.ts\`

## Changes nobody has to know of

- Only a comment changed.
`,
  );
  assert.doesNotMatch(notes, /older|never/);
  // From a folder below it gives the same.
  assert.equal(
    notesOf(join(folder, "release"), last, SAME_FIGURE).notes,
    notes,
  );
});

test("a note that replaces a like one of an older release is not lost, and two of one commit stand by their path", (t) => {
  const { folder, git, commit } = repository(t);
  commit({ "release/changes/older.md": note("one") });
  git("tag", `v${LAST}`);
  const last = commit({
    "release/changes/older.md": null,
    "release/changes/b.md": note("one"),
    "release/changes/a.md": note("two"),
  });
  const { notes } = notesOf(folder, last, SAME_FIGURE);
  assert.deepEqual(notes.match(/^### .*$/gm), [
    "### What two is.",
    "### What one is.",
  ]);
});

test("the counts compare the held files of two releases, and a moved file counts once", (t) => {
  const { folder, git, commit } = repository(t);
  commit({
    "changed.ts": "1",
    "same.ts": "same",
    "old.ts": "old",
    "gone.ts": "gone",
    "tools/one.ts": "1",
  });
  git("tag", `v${LAST}`);
  const second = commit({
    "changed.ts": "2",
    "new-1.ts": "new",
    "new-2.ts": "new",
    "old.ts": null,
    "moved.ts": "old, and changed",
    "gone.ts": null,
    "release/changes/one.md": note(
      "one",
      "moved: old.ts -> moved.ts",
      "gone: gone.ts",
    ),
  });
  const counts = "Files: 1 changed, 2 added, 1 moved, 1 gone.";
  assert.deepEqual(countsIn(notesOf(folder, second, NEXT).notes), [counts]);

  const third = commit({ "tools/one.ts": "2", "tools/two.ts": "2" });
  assert.deepEqual(countsIn(notesOf(folder, third, NEXT).notes), [counts]);

  const fourth = commit({ "release/form.json": formWith("same.ts") });
  assert.deepEqual(countsIn(notesOf(folder, fourth, NEXT).notes), [
    "Files: 1 changed, 2 added, 1 moved, 2 gone.",
  ]);
});

test("FRLS-0027 a file that moved twice stands once, and one that came and went stands nowhere", (t) => {
  const { folder, git, commit } = repository(t);
  commit({ a: "a", d: "d", f: "f" });
  git("tag", `v${LAST}`);
  // The notes come in another order than that of their names.
  commit({
    a: null,
    b: "a",
    d: null,
    e: "d",
    f: null,
    g: "f",
    h: "h",
    "release/changes/z.md": note(
      "z",
      "moved: a -> b",
      "moved: d -> e",
      "moved: f -> g",
    ),
  });
  const last = commit({
    b: null,
    c: "a",
    e: null,
    g: null,
    f: "f",
    h: null,
    "release/changes/y.md": note(
      "y",
      "moved: b -> c",
      "moved: g -> f",
      "gone: e",
      "gone: h",
    ),
  });
  assert.equal(
    notesOf(folder, last, NEXT).moved,
    `{
  "since": "${LAST}",
  "moved": [
    {
      "from": "a",
      "to": "c"
    }
  ],
  "gone": [
    "d"
  ]
}
`,
  );
});

test("the lines of one note happen at once, and both lists follow the plain order of the signs", (t) => {
  const { folder, git, commit } = repository(t);
  commit({ a: "a", b: "b", Z: "Z", ä: "ä", x: "x", X: "X", again: "1" });
  git("tag", `v${LAST}`);
  commit({
    a: "b",
    b: "a",
    Z: null,
    z: "Z",
    ä: null,
    x: null,
    X: "ä",
    again: null,
    "release/changes/one.md": note(
      "one",
      "moved: ä -> X",
      "moved: a -> b",
      "moved: b -> a",
      "moved: Z -> z",
      "gone: x",
      "gone: X",
      "gone: again",
    ),
  });
  // A file that is written anew at its old place did not go.
  const last = commit({ again: "2" });
  const { notes, moved } = notesOf(folder, last, NEXT);
  assert.deepEqual(JSON.parse(moved), {
    since: LAST,
    moved: [
      { from: "Z", to: "z" },
      { from: "a", to: "b" },
      { from: "b", to: "a" },
      { from: "ä", to: "X" },
    ],
    gone: ["X", "x"],
  });
  assert.deepEqual(countsIn(notes), [
    "Files: 1 changed, 0 added, 4 moved, 2 gone.",
  ]);
});

test("a move without a higher first figure is refused", (t) => {
  const { folder, git, commit } = repository(t);
  commit({ "apps/old.ts": "old" });
  git("tag", `v${LAST}`);
  const last = commit({
    "apps/old.ts": null,
    "apps/new.ts": "old",
    "release/changes/one.md": note("one", "moved: apps/old.ts -> apps/new.ts"),
  });
  assert.throws(() => notesOf(folder, last, SAME_FIGURE), /apps\/old\.ts/);
  const { notes, moved } = notesOf(folder, last, NEXT);
  assert.match(notes, /^- Moved: `apps\/old\.ts` -> `apps\/new\.ts`$/m);
  assert.deepEqual(JSON.parse(moved), {
    since: LAST,
    moved: [{ from: "apps/old.ts", to: "apps/new.ts" }],
    gone: [],
  });
});

test("a release is never its own predecessor, and the first one has none", (t) => {
  const { folder, git, commit } = repository(t);
  commit({ "one.ts": "1" });
  git("tag", "v-next");
  git("tag", "v9");
  const first = commit({
    "two.ts": "2",
    "release/changes/one.md": note("one", "moved: one.ts -> two.ts"),
  });
  assert.equal(releaseBefore(folder, first), null);
  const texts = notesOf(folder, first, LAST);
  assert.match(texts.notes, /^This is the first release\.$/m);
  assert.match(texts.notes, /^### What one is\.$/m);
  assert.deepEqual(countsIn(texts.notes), []);
  assert.deepEqual(JSON.parse(texts.moved), { since: "", moved: [], gone: [] });

  git("tag", `v${LAST}`);
  assert.equal(releaseBefore(folder, first), null);
  assert.deepEqual(notesOf(folder, first, LAST), texts);

  // The same for a commit that has a release before it. As a text 10 comes before 9.
  const ninth = "9.20270113093005.0";
  const tenth = "10.20270114093005.0";
  commit({ "two.ts": "3" });
  git("tag", `v${tenth}`);
  commit({ "two.ts": "4" });
  git("tag", `v${ninth}`);
  const last = commit({ "two.ts": "5" });
  assert.equal(releaseBefore(folder, last), tenth);
  const number = "11.20270202093005.0";
  const before = notesOf(folder, last, number);
  // An annotated tag is one too.
  git("tag", "--annotate", "--message=one", `v${number}`);
  assert.equal(releaseBefore(folder, last), tenth);
  assert.deepEqual(notesOf(folder, last, number), before);
});
