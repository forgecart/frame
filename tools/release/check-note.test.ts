import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { noteFaults } from "./check-note.ts";

const PROGRAM = join(import.meta.dirname, "check-note.ts");
const FORM = "release/form.json";
const OLD = "release/changes/old.md";
const NEW = "release/changes/new.md";
const TAG = "v1.20270112093005.0";

const fields = {
  major: 1,
  npm: "closed",
  kept: ["SHOP.md", "apps/one/custom/"],
  left_out: ["release/", "tools/"],
  scripts: ["dev"],
};
const form = (change: Partial<typeof fields> = {}) =>
  JSON.stringify({ ...fields, ...change });
const note = (...lines: string[]) =>
  ["what: One.", "why: Two.", "see: Three.", ...lines, ""].join("\n");

/** A small repository with one commit on `main` and the branch `change` checked out. */
function repository(t: TestContext, files: Record<string, string> = {}) {
  const folder = mkdtempSync(join(tmpdir(), "frame-note-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const env = {
    PATH: process.env.PATH,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Author",
    GIT_AUTHOR_EMAIL: "author@frame.example",
    GIT_COMMITTER_NAME: "Committer",
    GIT_COMMITTER_EMAIL: "committer@frame.example",
  };
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: folder, encoding: "utf8", env }).trim();
  /** Writes each file, and takes away the one that has no text. */
  const write = (changes: Record<string, string | undefined>) => {
    for (const [path, text] of Object.entries(changes)) {
      const place = join(folder, path);
      if (text === undefined) {
        rmSync(place);
        continue;
      }
      mkdirSync(dirname(place), { recursive: true });
      writeFileSync(place, text);
    }
  };
  const commit = (changes: Record<string, string | undefined>) => {
    write(changes);
    git("add", "--all");
    git("commit", "--quiet", "--message=one");
  };
  /** What is wrong with a change that is one commit on the first one. */
  const faultsOf = (changes: Record<string, string | undefined>) => {
    git("reset", "--quiet", "--hard", "main");
    commit(changes);
    return noteFaults(folder, "main");
  };
  const program = (...args: string[]) =>
    spawnSync(process.execPath, [PROGRAM, ...args], {
      cwd: folder,
      encoding: "utf8",
      env,
    });

  git("init", "--quiet", "--initial-branch=main");
  commit({
    [FORM]: form(),
    [OLD]: note(),
    "SHOP.md": "shop",
    "apps/one/custom/a.ts": "a",
    "apps/one/custom/below/b.ts": "b",
    "apps/one/list.ts": "list",
    "apps/one/page.ts": "page",
    "tools/one.ts": "one",
    ...files,
  });
  git("switch", "--quiet", "--create", "change");
  return { git, write, commit, faultsOf, program, folder };
}

/** Each fault begins with the path it is about, so these are the paths of some faults. */
const pathsOf = (faults: string[]) =>
  faults.map((fault) => fault.slice(0, fault.indexOf(": ")));

test("FRLS-0030 a change of a held file without a note is refused with the file and what to write", (t) => {
  const { git, write, faultsOf, folder } = repository(t);

  const faults = faultsOf({ "apps/one/page.ts": "other" });
  assert.deepEqual(pathsOf(faults), ["apps/one/page.ts"]);
  for (const line of ["what: ", "why: ", "see: "])
    assert.ok(faults[0].split("\n").includes(line), line);
  assert.match(faults[0], /release\/changes\/<word>\.md/);
  assert.match(faults[0], /`none: <reason>`/);
  assert.match(faults[0], /`The note of a change` in `CONTRIBUTING\.md`/);

  // One text names all the files, and has lines ready for the one that is gone, for which `none` is not enough.
  const more = faultsOf({
    "apps/one/page.ts": "other",
    "apps/one/new.ts": "new",
    "apps/one/list.ts": undefined,
  });
  assert.equal(more.length, 1);
  const lines = more[0].split("\n");
  assert.ok(lines[0].startsWith("apps/one/list.ts: "));
  for (const line of [
    "apps/one/page.ts",
    "apps/one/new.ts",
    "moved: `apps/one/list.ts` -> ",
    "gone: `apps/one/list.ts`",
  ])
    assert.ok(lines.includes(line), line);
  assert.doesNotMatch(more[0], /none/);

  // What stays in this repository asks for no note.
  assert.deepEqual(faultsOf({ "tools/one.ts": "other" }), []);

  // What is not committed is not seen, staged or not, and neither is a note.
  git("reset", "--quiet", "--hard", "main");
  write({ "apps/one/page.ts": "other", "apps/one/list.ts": "other" });
  git("add", "apps/one/list.ts");
  assert.deepEqual(noteFaults(folder, "main"), []);
  assert.equal(faultsOf({ "apps/one/page.ts": "other" }).length, 1);
  write({ [NEW]: note() });
  assert.equal(noteFaults(folder, "main").length, 1);

  // What the other branch got in the meantime is no part of the change.
  git("clean", "--quiet", "--force");
  git("switch", "--quiet", "main");
  git("switch", "--quiet", "--create", "ahead");
  write({ "apps/one/list.ts": "other" });
  git("commit", "--quiet", "--all", "--message=two");
  git("switch", "--quiet", "change");
  assert.deepEqual(pathsOf(noteFaults(folder, "ahead")), ["apps/one/page.ts"]);
});

test("FRLS-0031 a new note lets a change through, and an old one that was changed is refused and counts for nothing", (t) => {
  const { faultsOf } = repository(t);
  const change = { "apps/one/page.ts": "other" };

  assert.deepEqual(faultsOf({ ...change, [NEW]: note() }), []);
  assert.deepEqual(
    faultsOf({ ...change, [NEW]: "none: Only a comment changed.\n" }),
    [],
  );

  for (const old of [note("security: yes"), undefined]) {
    const [fault, ...more] = faultsOf({ [OLD]: old });
    assert.ok(fault.startsWith(`${OLD}: `));
    assert.match(fault, /Put it back as it was .* write a new note/);
    assert.deepEqual(more, []);
    // It does not speak for the change beside it, which still lacks its own.
    assert.deepEqual(pathsOf(faultsOf({ ...change, [OLD]: old })), [
      OLD,
      "apps/one/page.ts",
    ]);
    assert.deepEqual(
      pathsOf(faultsOf({ ...change, [OLD]: old, [NEW]: note() })),
      [OLD],
    );
  }

  // Every new note has to have the form of one, also where none is asked for.
  const broken = faultsOf({ "tools/one.ts": "other", [NEW]: "what: One.\n" });
  assert.equal(broken.length, 1);
  assert.ok(broken[0].startsWith(`${NEW}:1: `));
  // A file that is no `<word>.md` in this folder is no note.
  for (const path of ["release/changes/new.txt", "release/changes/a/new.md"])
    assert.deepEqual(pathsOf(faultsOf({ ...change, [path]: note() })), [
      "apps/one/page.ts",
    ]);
});

test("FRLS-0032 a held file that was moved or removed has to stand in the note, and a move raises the first figure", (t) => {
  const { git, commit, faultsOf, folder } = repository(t);
  git("tag", TAG, "main");
  const [from, to] = ["apps/one/list.ts", "apps/one/list/list.ts"];
  const move = { [from]: undefined, [to]: "list" };
  const moved = `moved: \`${from}\` -> \`${to}\``;

  for (const text of [note(), "none: Nobody has to know.\n"])
    assert.deepEqual(
      pathsOf(
        faultsOf({ ...move, "apps/one/page.ts": undefined, [NEW]: text }),
      ),
      [from, "apps/one/page.ts"],
    );
  // A file that is gone without a new place asks for no other first figure.
  assert.deepEqual(
    faultsOf({
      "apps/one/page.ts": undefined,
      [NEW]: note("gone: `apps/one/page.ts`"),
    }),
    [],
  );

  // A file that is only written into `left_out` is gone for every project.
  const leftOut = { [FORM]: form({ left_out: [...fields.left_out, from] }) };
  const [fault, ...more] = faultsOf(leftOut);
  assert.ok(fault.startsWith(`${from}: `));
  assert.ok(fault.split("\n").includes(`gone: \`${from}\``));
  assert.deepEqual(more, []);
  assert.deepEqual(pathsOf(faultsOf({ ...leftOut, [NEW]: note() })), [from]);
  assert.deepEqual(
    faultsOf({ ...leftOut, [NEW]: note(`gone: \`${from}\``) }),
    [],
  );

  // A line has to be true: the old place is held no more, and the new one is.
  assert.deepEqual(pathsOf(faultsOf({ [NEW]: note(`gone: \`${from}\``) })), [
    from,
  ]);
  const raised = { [FORM]: form({ major: 2 }) };
  assert.deepEqual(
    pathsOf(faultsOf({ ...raised, [to]: "list", [NEW]: note(moved) })),
    [from],
  );
  assert.deepEqual(
    pathsOf(faultsOf({ ...raised, [from]: undefined, [NEW]: note(moved) })),
    [to],
  );

  const low = faultsOf({ ...move, [NEW]: note(moved) });
  assert.deepEqual(pathsOf(low), [FORM]);
  assert.match(low[0], /write 2 there/);
  assert.deepEqual(faultsOf({ ...move, ...raised, [NEW]: note(moved) }), []);

  // While no release has the raised figure, a second move needs no other.
  git("branch", "--quiet", "second");
  git("switch", "--quiet", "second");
  commit({
    "apps/one/page.ts": undefined,
    "apps/one/page/page.ts": "page",
    "release/changes/second.md": note(
      "moved: `apps/one/page.ts` -> `apps/one/page/page.ts`",
    ),
  });
  assert.deepEqual(noteFaults(folder, "change"), []);
  // The last release is the highest one, and a tag of another form is none.
  git("tag", "v10.20270112093005.0", "change");
  git("tag", "v9.20270113093005.0", "change");
  git("tag", "v99", "change");
  const [high] = noteFaults(folder, "change");
  assert.ok(high.startsWith(`${FORM}: `));
  assert.match(high, /write 11 there/);
});

test("FRLS-0033 once a release stands a place of the merchant changes only by moving whole", (t) => {
  const { git, faultsOf } = repository(t);
  const changes = [
    { "SHOP.md": "other" },
    { "SHOP.md": undefined },
    { "apps/one/custom/new.ts": "new" },
  ];
  const withNote = (change: Record<string, string | undefined>) => {
    const [[path, text]] = Object.entries(change);
    return {
      ...change,
      [NEW]: text === undefined ? note(`gone: \`${path}\``) : note(),
    };
  };
  for (const change of changes)
    assert.deepEqual(faultsOf(withNote(change)), []);
  // A tag that only the branch has is no release that stands.
  faultsOf(withNote(changes[0]));
  git("tag", TAG);
  assert.deepEqual(faultsOf(withNote(changes[0])), []);
  git("tag", "--delete", TAG);

  git("tag", TAG, "main");
  for (const change of changes)
    assert.deepEqual(pathsOf(faultsOf(withNote(change))), Object.keys(change));

  const files = ["a.ts", "below/b.ts"];
  const lines = files.map(
    (file) => `moved: \`apps/one/custom/${file}\` -> \`apps/one/own/${file}\``,
  );
  const olds = files.map((file) => `apps/one/custom/${file}`);
  const move = {
    [FORM]: form({ major: 2, kept: ["SHOP.md", "apps/one/own/"] }),
    "apps/one/custom/a.ts": undefined,
    "apps/one/custom/below/b.ts": undefined,
    "apps/one/own/a.ts": "a",
    "apps/one/own/below/b.ts": "b",
    [NEW]: note(...lines),
  };
  assert.deepEqual(faultsOf(move), []);
  const rows: [
    why: string,
    change: Record<string, string | undefined>,
    paths: string[],
  ][] = [
    ["one byte is another", { "apps/one/own/a.ts": "A" }, olds],
    [
      "the form does not name the new place",
      { [FORM]: form({ major: 2, kept: ["SHOP.md"] }) },
      olds,
    ],
    [
      "the form still names the old place",
      {
        [FORM]: form({ major: 2, kept: [...fields.kept, "apps/one/own/"] }),
      },
      olds,
    ],
    [
      "the note names one of the two as gone",
      { [NEW]: note(lines[0], `gone: \`${olds[1]}\``) },
      olds,
    ],
    [
      "the first figure is not raised",
      { [FORM]: form({ kept: ["SHOP.md", "apps/one/own/"] }) },
      [FORM],
    ],
    [
      "another place of the merchant is touched too",
      { "SHOP.md": "other" },
      ["SHOP.md"],
    ],
    [
      "a new file stands in the old place",
      { "apps/one/custom/new.ts": "new" },
      ["apps/one/custom/new.ts"],
    ],
  ];
  for (const [why, change, paths] of rows)
    assert.deepEqual(pathsOf(faultsOf({ ...move, ...change })), paths, why);

  // A place that is one file moves in the same way.
  assert.deepEqual(
    faultsOf({
      [FORM]: form({ major: 2, kept: ["docs/SHOP.md", "apps/one/custom/"] }),
      "SHOP.md": undefined,
      "docs/SHOP.md": "shop",
      [NEW]: note("moved: `SHOP.md` -> `docs/SHOP.md`"),
    }),
    [],
  );
});

test("the program ends with 1 for a fault, and says in a sentence when the history is missing", (t) => {
  const { git, commit, program, folder } = repository(t);
  commit({ "apps/one/page.ts": "other" });
  const refused = program("main");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /^apps\/one\/page\.ts: /);

  commit({ [NEW]: note() });
  const passed = program("main");
  assert.equal(passed.status, 0);
  assert.match(passed.stdout, /^[^\n]*release\/changes\/new\.md[^\n]*\n$/);
  assert.equal(passed.stderr, "");
  // The branch may be any commit, such as one that lies beside HEAD.
  assert.equal(program("main", "HEAD^").status, 1);
  assert.deepEqual(pathsOf(noteFaults(folder, "main", "HEAD^")), [
    "apps/one/page.ts",
  ]);
  const untouched = program("HEAD");
  assert.equal(untouched.status, 0);
  assert.match(untouched.stdout, /^[^\n]*needs no note\.\n$/);

  // A branch that began on its own, one that nobody knows, and one from before the form.
  git("switch", "--quiet", "--orphan", "other");
  commit({ "one.md": "one" });
  git("switch", "--quiet", "--create", "later");
  commit({ [FORM]: form() });
  for (const base of ["main", "nobody", "other"]) {
    const { status, stdout, stderr } = program(base);
    assert.equal(status, 1, base);
    assert.match(
      stdout + stderr,
      /^[^\n]*fetch the whole history, or bring your branch up to date\.\n$/,
      base,
    );
    assert.doesNotMatch(stdout + stderr, /^ {4}at /m);
  }
  assert.equal(program().status, 1);
});
