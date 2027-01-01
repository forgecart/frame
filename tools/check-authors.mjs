// A commit names who made it: people, and our own builder where it took part. It names no tool.
// Some programs write themselves into every commit and every pull request by themselves, as a second author
// or with a line that says what the text was generated with. What lands on main cannot be taken back,
// so this check looks at the commits that are not on main yet, and at the text of the pull request.
//
//   node tools/check-authors.mjs [base]
//   PULL_REQUEST_TEXT=<title and text> node tools/check-authors.mjs [base]
//
// The base is origin/main where none is given.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** The line for a commit that our builder took part in, when a person makes it. */
export const BUILDER =
  "Co-authored-by: factory-forgecart[bot] <359828196+factory-forgecart[bot]@users.noreply.github.com>";

/** The bots that may be an author here. */
const BOTS = [
  "factory-forgecart[bot]",
  "dependabot[bot]",
  "github-actions[bot]",
];

/** "Co-authored-by: a name <an address>", and every other line that ends in "-by", wherever it stands in the text. */
const PERSON = /^[\s>*_-]*[a-z]+(?:-[a-z]+)*-by\s*:\s*(\S.*)$/i;

/**
 * "Generated with [a program](its address)", or the same behind a picture sign, and the address of a talk
 * with a program, also where it stands alone on its line.
 */
const MADE_WITH = [
  /^\P{L}*(?:generated|made|written|created|built) (?:with|by|using) \[[^\]]+\]\(https?:/iu,
  /^[\s>*_-]*\p{Extended_Pictographic}\P{L}*(?:generated|made|written|created|built) (?:with|by|using) /iu,
  /^[\s>*_-]*[a-z]+-session\s*:\s*https?:/i,
  /^[\s>*_<-]*https?:\/\/\S+\/session_\w+[\s>*_]*$/i,
];

/** Whether "a name <an address>" is a program: a bot that is none of ours, or an address nobody reads, but for GitHub's own. */
export function isTool(who) {
  const bot = /\S+\[bot\]/.exec(who)?.[0];
  if (bot !== undefined) return !BOTS.includes(bot);
  return /<(?:no-?reply|do-?not-?reply)@(?!github\.com>)/i.test(who);
}

/** The lines of a text that name a tool. */
export function toolLines(text) {
  return text.split(/\r?\n/).filter((line) => {
    const who = PERSON.exec(line)?.[1];
    return (
      (who !== undefined && isTool(who)) ||
      MADE_WITH.some((form) => form.test(line))
    );
  });
}

/** What is wrong with one commit, given as git log writes it below: its number, its author, its committer and its message. */
export function faultsOf(commit) {
  const [id, author, committer, ...message] = commit.split("\n");
  const what = `commit ${id.slice(0, 12)}`;
  return [
    ...[author, committer]
      .filter(isTool)
      .map((who) => `${what} is by ${who}: make it anew in your own name`),
    ...toolLines(message.join("\n")).map(
      (line) =>
        `${what} has the line "${line.trim()}": take it out and make the commit anew (git commit --amend, or git rebase for an earlier one)`,
    ),
  ];
}

function main() {
  const base = process.argv[2] ?? "origin/main";
  const commits = execFileSync(
    "git",
    ["log", "-z", "--format=%H%n%an <%ae>%n%cn <%ce>%n%B", `${base}..HEAD`],
    { encoding: "utf8", maxBuffer: 1 << 28 },
  )
    .split("\0")
    .filter(Boolean);
  const text = process.env.PULL_REQUEST_TEXT ?? "";
  const faults = [
    ...commits.flatMap(faultsOf),
    ...toolLines(text).map(
      (line) =>
        `the pull request has the line "${line.trim()}": take it out, then push a commit, or close the pull request and open it again`,
    ),
  ];
  if (faults.length > 0) {
    console.error(
      `A commit here names people and our own builder, and no tool:\n${faults.join("\n")}\n` +
        `Where our builder took part, this line names it: ${BUILDER}`,
    );
    process.exit(1);
  }
  console.log(`${commits.length} commits, and none names a tool.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
