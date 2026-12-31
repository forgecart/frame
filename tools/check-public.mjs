// Everybody can read this repository, and what was pushed once cannot be taken back.
// This check looks through every tracked file for things that must never be in it: keys, passwords and addresses of private networks.
// What is private and has no form of its own, such as a name, stands in a list that is not in the repository:
// each line is a regular expression, and a line that begins with # is a remark.
//
//   node tools/check-public.mjs [file ...]
//   FRAME_PRIVATE_WORDS=<file> node tools/check-public.mjs [file ...]
//
// With files it looks through those alone: one that git does not track yet, or a text that is about to go out.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Files that hold keys or the settings of one machine, and pictures out of their place, by name. */
const FILES = [
  {
    what: "a file with settings of one machine",
    form: /(^|\/)\.env(\.(?!example$)[^/]+)?$/,
  },
  {
    what: "a file with a key",
    form: /\.(pem|key|p12|pfx|jks|keystore)$|(^|\/)id_(rsa|ed25519|ecdsa)$/,
  },
  {
    // Nobody sees what stands in a picture by reading a change, so there are few places for one.
    what: "a picture outside of the folders `public` and `browser/pictures` of an app or a package",
    form: /^(?!(apps|packages)\/[^/]+\/(public|browser\/pictures)\/).*\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i,
  },
];

/** Text that has the form of a key or of a private address. */
const TEXTS = [
  { what: "a private key", form: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    what: "a key of ForgeCart",
    form: /\bfc_(v\d+|pub|sec|secret)_[0-9A-Za-z]{8,}/,
  },
  {
    what: "a token of GitHub",
    form: /\b(gh[pousr]_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{30,})/,
  },
  { what: "a token of npm", form: /\bnpm_[0-9A-Za-z]{30,}/ },
  { what: "a key of Anthropic or OpenAI", form: /\bsk-[0-9A-Za-z_-]{20,}/ },
  { what: "a key of Stripe", form: /\b[rs]k_(live|test)_[0-9A-Za-z]{16,}/ },
  { what: "a key of Google", form: /\bAIza[0-9A-Za-z_-]{35}/ },
  { what: "a key of Amazon", form: /\bAKIA[0-9A-Z]{16}\b/ },
  {
    what: "a signed token",
    form: /\beyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}\./,
  },
  {
    what: "a password in an address",
    form: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'`]+:[^\s/@"'`]+@/,
  },
  {
    what: "an address of a private network",
    form: /\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b|\.svc\.cluster\.local\b/,
  },
];

/** The expressions of a list of private words. A line that is none is named by its number, since the list is private. */
export function wordsOf(list) {
  const words = [];
  for (const [index, line] of list.split(/\r?\n/).entries()) {
    if (line.trim() === "" || line.startsWith("#")) continue;
    try {
      words.push(new RegExp(line, "gi"));
    } catch {
      throw new Error(
        `Line ${index + 1} of the list of private words is no regular expression.`,
      );
    }
  }
  if (words.length === 0)
    throw new Error("The list of private words is empty.");
  return words;
}

/** What is wrong with one file, as lines that name the place and never repeat what was found. */
export function faultsOf(path, text, words = []) {
  const shown = words.reduce((name, word) => name.replace(word, "…"), path);
  const faults = FILES.filter(({ form }) => form.test(path)).map(
    ({ what }) => `${shown}: ${what}`,
  );
  if (shown !== path) faults.push(`${shown}: a private word in its name`);
  for (const [index, line] of text.split("\n").entries()) {
    for (const { what, form } of TEXTS) {
      if (form.test(line)) faults.push(`${shown}:${index + 1}: ${what}`);
    }
    if (words.some((word) => line.search(word) !== -1)) {
      faults.push(`${shown}:${index + 1}: a private word`);
    }
  }
  return faults;
}

function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

/**
 * What can be read in a file. The pixels of a PNG are packed, and among so many bytes chance writes any word:
 * they are left out, and what else stands in the picture, such as a remark of the program that made it, is read.
 */
export function textOf(file) {
  if (file.toString("latin1", 0, 8) !== "\x89PNG\r\n\x1a\n")
    return file.toString("utf8");
  let text = "";
  for (let start = 8; start < file.length;) {
    // The length of what a piece holds, the kind of the piece, what it holds and four bytes to check it.
    const end = start + file.readUInt32BE(start) + 12;
    if (file.toString("latin1", start + 4, start + 8) !== "IDAT")
      text += `${file.toString("utf8", start + 4, end)}\n`;
    start = end;
  }
  return text;
}

function main() {
  const list = process.env.FRAME_PRIVATE_WORDS;
  const words = list === undefined ? [] : wordsOf(readFileSync(list, "utf8"));
  const named = process.argv.slice(2);
  const paths = named.length > 0 ? named : trackedFiles();
  const faults = paths.flatMap((path) =>
    faultsOf(path, textOf(readFileSync(path)), words),
  );
  if (faults.length > 0) {
    console.error(
      `This must not be in a public repository:\n${faults.join("\n")}`,
    );
    process.exit(1);
  }
  const how = words.length > 0 ? ", also by the list of private words" : "";
  console.log(
    `${paths.length} files, nothing in them that must stay private${how}.`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
