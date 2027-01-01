// Which files of a commit a release gives to every project, and which of them belong to the merchant.
// The lists stand in `release/form.json`. A file is held unless `left_out` names it, so nothing is forgotten in silence.
//
// Every path begins at the top folder and has `/` between its parts. An entry has one of these forms:
//
//   SHOP.md                    this one file
//   release/                   everything below this folder
//   **/browser/                in `left_out`: everything below a folder of this name, wherever it stands
//   **/*.test.ts               in `left_out`: every file with this ending, wherever it stands
//   !tools/check-release.mjs   in `left_out`: takes this one file back in, wherever the entry stands in the list

import { execFileSync } from "node:child_process";

export type Form = {
  /** The first figure of the next number. */
  major: number;
  /** Whether a release goes to npm too. */
  npm: "closed" | "open";
  /** The places of the merchant, which no later release writes. */
  kept: string[];
  /** What stays in this repository. */
  left_out: string[];
  /** The scripts of the top `package.json` that a project keeps. */
  scripts: string[];
};

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

/** What each field has to be, in words and as a check. */
const FIELDS: Record<
  keyof Form,
  { want: string; fits: (value: unknown) => boolean }
> = {
  major: {
    want: "a whole number from 1 on",
    fits: (value) => Number.isSafeInteger(value) && Number(value) >= 1,
  },
  npm: {
    want: '"closed" or "open"',
    fits: (value) => value === "closed" || value === "open",
  },
  kept: { want: "a list of texts", fits: isTexts },
  left_out: { want: "a list of texts", fits: isTexts },
  scripts: { want: "a list of texts", fits: isTexts },
};

/** What is wrong with a path of a file or a folder, or nothing. */
function faultOfPath(path: string): string | undefined {
  if (path === "") return "a path is empty";
  if (path.startsWith("/")) return "a path begins at the top folder, without /";
  const parts = path.replace(/\/$/, "").split("/");
  if (parts.includes("..")) return "a path has no part ..";
  if (/^!|\*/.test(path) || parts.includes("") || parts.includes("."))
    return "there is no such form of an entry";
  return undefined;
}

/** What is wrong with an entry of `left_out`, or nothing. */
function faultOfLeftOut(entry: string): string | undefined {
  // An ending, and the name of a folder: each stands for a path of one part.
  if (/^\*\*\/\*\.[^*/]+$/.test(entry) || /^\*\*\/[^*/]+\/$/.test(entry))
    return faultOfPath(entry.replace(/^\*\*\/\*?/, ""));
  if (!entry.startsWith("!")) return faultOfPath(entry);
  if (entry.endsWith("/")) return "only one file can be taken back in";
  return faultOfPath(entry.slice(1));
}

/** Reads the text of `release/form.json`. An error begins with the name of the field. */
export function readForm(text: string): Form {
  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("The form is no object with fields.");
  for (const field of Object.keys(value))
    if (!Object.hasOwn(FIELDS, field))
      throw new Error(`${field}: nobody knows this field`);
  for (const [field, { want, fits }] of Object.entries(FIELDS)) {
    if (!Object.hasOwn(value, field)) throw new Error(`${field}: is missing`);
    if (!fits((value as Record<string, unknown>)[field]))
      throw new Error(`${field}: has to be ${want}`);
  }
  const form = value as Form;
  for (const [field, faultOf] of [
    ["kept", faultOfPath],
    ["left_out", faultOfLeftOut],
  ] as const) {
    for (const entry of form[field]) {
      const fault = faultOf(entry);
      if (fault !== undefined)
        throw new Error(`${field}: ${JSON.stringify(entry)}: ${fault}`);
    }
  }
  // A kept folder ends with /, so an entry for some files in it does not meet it.
  for (const place of form.kept)
    if (!isHeld(form, place))
      throw new Error(`left_out: ${JSON.stringify(place)} is kept too`);
  return form;
}

/** Whether an entry without `!` meets a file, or a folder that is written with / at its end. */
function meets(entry: string, path: string): boolean {
  if (entry.startsWith("**/*")) return path.endsWith(entry.slice(4));
  if (entry.startsWith("**/")) return `/${path}`.includes(entry.slice(2));
  return entry.endsWith("/") ? path.startsWith(entry) : path === entry;
}

/** Whether a path is a place of the merchant. It does not ask whether the file is there. */
export function isKept(form: Form, path: string): boolean {
  return form.kept.some((entry) => meets(entry, path));
}

/** Whether a release holds a path. It does not ask whether the file is there. */
export function isHeld(form: Form, path: string): boolean {
  return (
    form.left_out.includes(`!${path}`) ||
    !form.left_out.some((entry) => !entry.startsWith("!") && meets(entry, path))
  );
}

/** The files of a commit that a release holds, in git's order. It never looks at the working tree. */
export function heldFiles(
  form: Form,
  commit: string,
  folder = ".",
): { path: string; mode: string; object: string }[] {
  // With -z git writes every path as it is, and without it some of them in quotes.
  return execFileSync("git", ["ls-tree", "-r", "-z", "--full-tree", commit], {
    cwd: folder,
    encoding: "utf8",
    maxBuffer: 1024 ** 3,
  })
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      // <mode> <kind> <object><tab><path>
      const tab = line.indexOf("\t");
      const [mode, , object] = line.slice(0, tab).split(" ");
      return { path: line.slice(tab + 1), mode, object };
    })
    .filter(({ path }) => isHeld(form, path));
}
