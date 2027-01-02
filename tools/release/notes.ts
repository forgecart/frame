// Puts the notes of a release together: what came into the branch since the release before, for a project that exists
// already. It makes two texts, `release/notes.md` for people and `release/moved.json` for programs, and reads both out
// of git alone: the working tree changes nothing about them, and the same commit always gives the same bytes.

import { execFileSync } from "node:child_process";

import { heldFiles, readForm } from "./form.ts";
import { type Note, readNote } from "./note.ts";
import { compare, majorOf } from "./number.ts";

type Told = Exclude<Note, { none: string }>;

/** The files that a project has to follow: each by its place in the release before. */
type Moves = { moved: { from: string; to: string }[]; gone: string[] };

const CHANGES = "release/changes";

const git = (folder: string, ...args: string[]): string =>
  execFileSync("git", args, {
    cwd: folder,
    encoding: "utf8",
    maxBuffer: 1024 ** 3,
  });

/** The texts of an answer that git gave with -z. */
const split = (answer: string): string[] => answer.split("\0").filter(Boolean);

/** The whole name of a tag, which no branch can have too. */
const tagOf = (number: string): string => `refs/tags/v${number}`;

function isNumber(text: string): boolean {
  try {
    majorOf(text);
    return true;
  } catch {
    return false;
  }
}

/** The number of the last release before this commit, or null where there is none. */
export function releaseBefore(folder: string, commit: string): string | null {
  // Without --no-contains a commit that has its tag already would come before itself.
  const numbers = git(
    folder,
    "tag",
    "--list",
    "v*",
    "--merged",
    commit,
    "--no-contains",
    commit,
  )
    .split("\n")
    .map((tag) => tag.slice(1))
    .filter(isNumber);
  return numbers.sort(compare).at(-1) ?? null;
}

/** The notes that the commit has and the release before has not, in the order in which they came to the branch. */
function notesSince(
  folder: string,
  commit: string,
  before: string | null,
): Note[] {
  const pathsOf = (at: string) =>
    split(
      git(
        folder,
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        "--full-tree",
        at,
        `${CHANGES}/`,
      ),
    );
  const old = new Set(before === null ? [] : pathsOf(tagOf(before)));
  // Git names the files of one commit by their path. Without --no-renames it would pass over a note that is
  // like one that the same commit takes away.
  const came = split(
    git(
      folder,
      "log",
      "--first-parent",
      "--reverse",
      "--diff-filter=A",
      "--no-renames",
      "--name-only",
      "--format=",
      "-z",
      before === null ? commit : `${tagOf(before)}..${commit}`,
      "--",
      `:/${CHANGES}`,
    ),
  );
  return pathsOf(commit)
    .filter((path) => !old.has(path))
    .sort((a, b) => came.lastIndexOf(a) - came.lastIndexOf(b))
    .map((path) => readNote(path, git(folder, "show", `${commit}:${path}`)));
}

/** Follows each file of the release before through the notes. `after` are the paths that this release holds. */
function movesOf(before: string[], after: string[], notes: Told[]): Moves {
  const places = new Map(before.map((path) => [path, path]));
  const went: string[] = [];
  // The lines of one note happen at once, so two files can change places in it.
  for (const note of notes)
    for (const [from, place] of places) {
      const move = note.moved.find((line) => line.from === place);
      if (move !== undefined) places.set(from, move.to);
      else if (note.gone.includes(place)) {
        places.delete(from);
        went.push(from);
      }
    }
  const moved = [...places]
    .filter(([from, to]) => from !== to)
    .map(([from, to]) => ({ from, to }))
    .sort((a, b) => (a.from < b.from ? -1 : 1));
  // A file that was written anew at its old place is back, unless another one moved there.
  const back = new Set(after);
  for (const { to } of moved) back.delete(to);
  return { moved, gone: went.filter((path) => !back.has(path)).sort() };
}

/** The line with the four counts over the held files of two releases, each given as its object by its path. */
function countsOf(
  before: Map<string, string>,
  after: Map<string, string>,
  moved: Moves["moved"],
): string {
  // A file that moved counts as moved alone.
  const [old, now] = [new Map(before), new Map(after)];
  for (const { from, to } of moved) {
    old.delete(from);
    now.delete(to);
  }
  const both = [...old].filter(([path]) => now.has(path));
  const changed = both.filter(([path, object]) => now.get(path) !== object);
  return `Files: ${changed.length} changed, ${now.size - both.length} added, ${moved.length} moved, ${old.size - both.length} gone.`;
}

/** The parts of a note in Markdown. */
function partsOf({ what, why, see, moved, text }: Told): string[] {
  const lines = [
    `- Why: ${why}`,
    `- How to see whether it matters: ${see}`,
    ...moved.map(({ from, to }) => `- Moved: \`${from}\` -> \`${to}\``),
  ];
  return [`### ${what}`, lines.join("\n"), ...(text === "" ? [] : [text])];
}

/** What the folder `release` of the package holds beside the list: two texts, each with one line break at its end. */
export function notesOf(
  folder: string,
  commit: string,
  number: string,
): { notes: string; moved: string } {
  const before = releaseBefore(folder, commit);
  const notes = notesSince(folder, commit, before);
  const told = notes.filter((note): note is Told => !("none" in note));
  const untold = notes.filter((note) => "none" in note);

  const parts = [`# ${number}`];
  let moves: Moves = { moved: [], gone: [] };
  if (before === null) parts.push("This is the first release.");
  else {
    const heldAt = (at: string) => {
      const form = readForm(git(folder, "show", `${at}:release/form.json`));
      return new Map(
        heldFiles(form, at, folder).map(({ path, object }) => [path, object]),
      );
    };
    const [old, now] = [heldAt(tagOf(before)), heldAt(commit)];
    moves = movesOf([...old.keys()], [...now.keys()], told);
    const [first] = moves.moved;
    if (first !== undefined && majorOf(number) <= majorOf(before))
      throw new Error(
        `${first.from} moved to ${first.to}, so the first figure of ${number} has to be higher than that of ${before}.`,
      );
    parts.push(
      `The release before is ${before}.`,
      countsOf(old, now, moves.moved),
    );
  }

  for (const [heading, some] of [
    ["## Security", told.filter(({ security }) => security)],
    ["## Changes", told.filter(({ security }) => !security)],
  ] as const)
    if (some.length > 0) parts.push(heading, ...some.flatMap(partsOf));
  if (untold.length > 0)
    parts.push(
      "## Changes nobody has to know of",
      untold.map(({ none }) => `- ${none}`).join("\n"),
    );

  return {
    notes: `${parts.join("\n\n")}\n`,
    moved: `${JSON.stringify({ since: before ?? "", ...moves }, null, 2)}\n`,
  };
}
