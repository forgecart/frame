// A push is public at once, and a later commit that takes something out leaves it in the history.
// So this looks through every commit that a push would bring, one by one, before anything leaves the computer:
// the files it added or changed, their names and its message, and the names of the branches and tags with the
// messages of the tags. What must not be there, tools/check-public.mjs knows. One find stops the push.
//
// git starts it through tools/hooks/pre-push. That is turned on once in each copy, and nothing does it by itself:
//
//   git config core.hooksPath tools/hooks
//
// FRAME_PRIVATE_WORDS has to name the file with the private words.
//
// Two things go past it:
// - A commit from before this file came has no folder tools/hooks. While such a commit is checked out,
//   git finds no hook and pushes without a word.
// - The title and the text of a pull request do not go through a push.
//   `node tools/check-public.mjs <file>` over them by hand stays the rule.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { faultsOf, textOf, wordsOf } from "../check-public.mjs";

/** The address with which Claude signs, and the place of the addresses that GitHub gives out to hide the real ones. */
const CLAUDE = ["noreply", "anthropic.com"].join("@");
const HIDDEN = ["", "users.noreply.github.com"].join("@");

/** What git answers. What it would put in the place of an object is not what it sends, so it has to give the object itself. */
function git(...words: string[]): Buffer {
  return execFileSync("git", ["--no-replace-objects", ...words], {
    maxBuffer: Infinity,
  });
}

/** The list of private words, or an end with one sentence: without the list a push would only seem to be looked through. */
function privateWords(): RegExp[] {
  const stop = (why: string): never => {
    console.error(
      `The push is stopped, because FRAME_PRIVATE_WORDS has to name the file with the private words: ${why}`,
    );
    process.exit(1);
  };
  const path = process.env.FRAME_PRIVATE_WORDS;
  if (!path) return stop("it is not set.");
  let list: string;
  try {
    list = readFileSync(path, "utf8");
  } catch {
    return stop("what it names cannot be read.");
  }
  try {
    return wordsOf(list);
  } catch (error) {
    return stop((error as Error).message);
  }
}

/** A message without the two kinds of public addresses in the lines that name who else made the commit. */
function withoutPublicAddresses(message: string): string {
  return message
    .split("\n")
    .map((line) =>
      /^co-authored-by:/i.test(line)
        ? line.replace(/[a-z0-9._+[\]-]+@[a-z0-9.-]+/gi, (address) => {
            const small = address.toLowerCase();
            return small === CLAUDE || small.endsWith(HIDDEN) ? "" : address;
          })
        : line,
    )
    .join("\n");
}

/** The message of a commit or a tag: what stands below the first empty line. The head above it names a person. */
function messageOf(kind: "commit" | "tag", id: string): string {
  const text = git("cat-file", kind, id).toString();
  return withoutPublicAddresses(text.slice(text.indexOf("\n\n") + 2));
}

/** The files that a commit added or changed; for a merge those that differ from each of its parents. */
function filesOf(commit: string): string[] {
  return git(
    "diff-tree",
    "-r",
    "--root",
    "-c",
    "--no-commit-id",
    "--name-only",
    "--no-renames",
    "--diff-filter=d",
    "-z",
    commit,
  )
    .toString()
    .split("\0")
    .filter(Boolean);
}

function main() {
  const words = privateWords();
  const [otherSide = ""] = process.argv.slice(2);
  const faults: string[] = [];
  const commits = new Set<string>();
  const look = (id: string, path: string, text: string) => {
    const digits = id === "" ? "" : `${id.slice(0, 12)} `;
    for (const fault of faultsOf(path, text, words))
      faults.push(`${digits}${fault}`);
  };

  for (const line of readFileSync(0, "utf8").split("\n").filter(Boolean)) {
    // Read from the end: what somebody typed for the local side can hold a space.
    const [, remoteRef = "", localId = ""] = line.split(" ").reverse();
    // Zeros alone stand for nothing: this branch or tag is taken away.
    if (/^0+$/.test(localId)) continue;
    look("", "the name of the branch or tag", remoteRef);
    if (git("cat-file", "-t", localId).toString().trim() === "tag")
      look(localId, "the message of the tag", messageOf("tag", localId));
    const brought = git("rev-list", localId, "--not", `--remotes=${otherSide}`);
    for (const commit of brought.toString().split("\n").filter(Boolean))
      commits.add(commit);
  }

  for (const commit of commits) {
    look(commit, "the message", messageOf("commit", commit));
    for (const path of filesOf(commit))
      look(commit, path, textOf(git("cat-file", "blob", `${commit}:${path}`)));
  }

  if (faults.length > 0) {
    console.error(faults.join("\n"));
    console.error(
      "The push is stopped. A further commit does not help, because the history keeps what was found: the commit has to be made anew.",
    );
    process.exit(1);
  }
  console.log(
    `${commits.size} commits, nothing in them that must stay private.`,
  );
}

main();
