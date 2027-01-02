// Every project has a copy of the files of a release. So a change of such a file says in a note what it means for a
// project that exists already, and this refuses the commits of a branch that do not bring the note they need.
// The form of a note stands in the head of `note.ts`, and `release/form.json` says which files a release holds.
//
//   node tools/release/check-note.ts <base> [<head>]
//
// <base> is what the branch will go into, for example `origin/main`, and <head> is the branch: HEAD when it is left away.
// What is compared are two commits: the last one that both share, and <head>. The working tree is never read.
// It ends with 1 when something is wrong.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import { heldFiles, isKept, readForm, type Form } from "./form.ts";
import { readNote } from "./note.ts";
import { compare, majorOf } from "./number.ts";

const FORM = "release/form.json";
const NOTES = "release/changes/";

/** What was found: the faults, and for a change without one the reason why it passes. */
type Finding = { faults: string[]; passes: string };

/** What git answers. What it complains of stays in the error. */
function git(folder: string, ...words: string[]): string {
  return execFileSync("git", words, {
    cwd: folder,
    encoding: "utf8",
    maxBuffer: 1024 ** 3,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** What git answers, or nothing where it finds none. */
function gitOrNothing(folder: string, ...words: string[]): string | undefined {
  try {
    return git(folder, ...words);
  } catch {
    return undefined;
  }
}

/** The object of each file that a release made of this commit holds, by its path. */
function objectsOf(form: Form, commit: string, folder: string) {
  return new Map(
    heldFiles(form, commit, folder).map(({ path, object }) => [path, object]),
  );
}

/** The object of each file below `release/changes`, by its path, whether a release holds it or not. */
function notesOf(form: Form, commit: string, folder: string) {
  const all = objectsOf({ ...form, left_out: [] }, commit, folder);
  return new Map([...all].filter(([path]) => path.startsWith(NOTES)));
}

/** The number of the last release that a commit has behind it, or nothing while there is none. */
function lastRelease(folder: string, commit: string): string | undefined {
  return git(folder, "tag", "--list", "v*", "--merged", commit)
    .split("\n")
    .map((tag) => tag.slice(1))
    .filter((number) => {
      try {
        majorOf(number);
        return true;
      } catch {
        return false;
      }
    })
    .sort(compare)
    .at(-1);
}

/** What to do when files that projects have are touched and there is no new note. */
function missingNote(gone: string[], others: string[]): string {
  const [first, ...more] = [...gone, ...others];
  return [
    `${first}: every project has a copy of what a release holds, and no new note says what this change means for one.`,
    ...(more.length > 0 ? ["It touches these files too:", ...more] : []),
    "",
    `Make the file \`${NOTES}<word>.md\`, with a word of your own, and fill in these lines:`,
    "",
    "what: ",
    "why: ",
    "see: ",
    ...gone.flatMap((path) => [`moved: \`${path}\` -> `, `gone: \`${path}\``]),
    "",
    gone.length > 0
      ? "Of the two lines for a file keep the one that is true: `moved` with its new place, or `gone`."
      : "If nobody has to know of the change, one line is enough in the file: `none: <reason>`.",
    "Read `The note of a change` in `CONTRIBUTING.md`.",
  ].join("\n");
}

/** The two states of a change: the form of each, and the objects of the files that a release made of it holds. */
type States = {
  before: Form;
  after: Form;
  held: Map<string, string>;
  holds: Map<string, string>;
};

/** A line `moved` of a new note. */
type Move = { note: string; from: string; to: string };

/** The old and the new paths of a place of the merchant that moved as a whole, and none when it did not. */
function pathsOfMove(
  { before, after, held, holds }: States,
  moved: Move[],
  place: string,
  files: string[],
): string[] {
  if (after.kept.includes(place)) return [];
  const moves = after.kept
    .filter(
      (next) =>
        !before.kept.includes(next) &&
        next.endsWith("/") === place.endsWith("/"),
    )
    .map((next) =>
      files.map((from) => ({ from, to: next + from.slice(place.length) })),
    )
    .find((pairs) =>
      pairs.every(
        ({ from, to }) =>
          holds.get(to) === held.get(from) &&
          moved.some((line) => line.from === from && line.to === to),
      ),
    );
  return moves?.flatMap(({ from, to }) => [from, to]) ?? [];
}

/** The touched files in a place of the merchant, each with its place, but for a place that moved as a whole. */
function touchedOfMerchant(states: States, moved: Move[], touched: string[]) {
  const found = new Map<string, string>();
  for (const place of states.before.kept) {
    const isIn = (path: string) =>
      isKept({ ...states.before, kept: [place] }, path);
    const files = [...states.held.keys()].filter(isIn);
    const passing = new Set(pathsOfMove(states, moved, place, files));
    for (const path of touched)
      if (isIn(path) && !passing.has(path)) found.set(path, place);
  }
  return found;
}

/** Compares the two states by the rules. */
function look(folder: string, base: string, head: string): Finding {
  const start = gitOrNothing(folder, "merge-base", base, head)?.trim();
  const formBefore =
    start && gitOrNothing(folder, "cat-file", "blob", `${start}:${FORM}`);
  if (!start || formBefore === undefined)
    return {
      faults: [
        `Git finds no commit with a \`${FORM}\` that \`${base}\` and ${head} share: fetch the whole history, or bring your branch up to date.`,
      ],
      passes: "",
    };

  const formAfter = gitOrNothing(folder, "cat-file", "blob", `${head}:${FORM}`);
  if (formAfter === undefined)
    return { faults: [`${FORM}: is gone. Put it back.`], passes: "" };
  let before: Form;
  let after: Form;
  let commit = start;
  try {
    before = readForm(formBefore);
    commit = head;
    after = readForm(formAfter);
  } catch (error) {
    return {
      faults: [
        `${FORM}: it cannot be read as it is in ${commit}: ${(error as Error).message}`,
      ],
      passes: "",
    };
  }

  const faults: string[] = [];
  const held = objectsOf(before, start, folder);
  const holds = objectsOf(after, head, folder);
  const gone = [...held.keys()].filter((path) => !holds.has(path));
  const others = [...holds.keys()].filter(
    (path) => holds.get(path) !== held.get(path),
  );
  const touched = [...gone, ...others];

  // An earlier note stays as it is, and only a new one speaks for this change.
  const notesBefore = notesOf(before, start, folder);
  const notesAfter = notesOf(after, head, folder);
  for (const [path, object] of notesBefore)
    if (notesAfter.get(path) !== object)
      faults.push(
        `${path}: this is the note of an earlier change, and it was ${notesAfter.has(path) ? "changed" : "removed"}. Put it back as it was in ${start.slice(0, 12)}, and write a new note for your change.`,
      );
  const fresh = [...notesAfter].filter(
    ([path]) =>
      !notesBefore.has(path) && /^[^/]+\.md$/.test(path.slice(NOTES.length)),
  );
  const moved: Move[] = [];
  const removed: { note: string; path: string }[] = [];
  for (const [note, object] of fresh) {
    try {
      const said = readNote(note, git(folder, "cat-file", "blob", object));
      if ("none" in said) continue;
      moved.push(...said.moved.map((line) => ({ note, ...line })));
      removed.push(...said.gone.map((path) => ({ note, path })));
    } catch (error) {
      faults.push((error as Error).message);
    }
  }

  const named = [
    ...moved.map(({ note, from }) => ({ note, path: from })),
    ...removed,
  ];
  if (touched.length > 0 && fresh.length === 0)
    faults.push(missingNote(gone, others));
  else
    for (const path of gone)
      if (!named.some((line) => line.path === path))
        faults.push(
          [
            `${path}: projects have this file, a later release holds it no more, and no new note says so. A note with \`none:\` is not enough here: write one of these two lines below \`what:\`, \`why:\` and \`see:\`.`,
            `moved: \`${path}\` -> <its new place>`,
            `gone: \`${path}\``,
          ].join("\n"),
        );
  for (const { note, path } of named)
    if (holds.has(path))
      faults.push(
        `${path}: ${note} says that this file was moved or is gone, and a release still holds it. Take the line out of the note.`,
      );
  for (const { note, from, to } of moved)
    if (!holds.has(to))
      faults.push(
        `${to}: ${note} says that \`${from}\` was moved to here, and a release holds no such file. Write the place where it is now, or a line \`gone\` when there is none.`,
      );

  const last = lastRelease(folder, start);
  if (last !== undefined) {
    if (moved.length > 0 && after.major <= majorOf(last))
      faults.push(
        `${FORM}: \`major\` is ${after.major}, and the last release is ${last}. A file was moved, so write ${majorOf(last) + 1} there.`,
      );
    for (const [path, place] of touchedOfMerchant(
      { before, after, held, holds },
      moved,
      touched,
    ))
      faults.push(
        `${path}: ${place} belongs to the merchant, and since the release ${last} no change touches it, with or without a note. Put it back as it was. Only a place that moves as a whole may pass: \`kept\` in \`${FORM}\` names the new place instead of the old one, every file has the same bytes there, a new note has a line \`moved\` for each, and \`major\` is above ${majorOf(last)}.`,
      );
  }

  return {
    faults,
    passes:
      touched.length === 0
        ? "No file that a release holds is touched, so the change needs no note."
        : `The change touches what a release holds, and brings a note: ${fresh.map(([path]) => path).join(", ")}.`,
  };
}

/** What is wrong with the notes of the commits between `base` and `head`, one text for each fault. */
export function noteFaults(
  folder: string,
  base: string,
  head = "HEAD",
): string[] {
  return look(folder, base, head).faults;
}

function main() {
  const [base, head = "HEAD"] = process.argv.slice(2);
  if (!base) {
    console.error(
      "Say what the branch will go into: node tools/release/check-note.ts origin/main",
    );
    process.exitCode = 1;
    return;
  }
  const { faults, passes } = look(".", base, head);
  if (faults.length > 0) {
    console.error(faults.join("\n\n"));
    process.exitCode = 1;
  } else console.log(passes);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
