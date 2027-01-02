// Makes one signed package public: as a release on GitHub, and after that on npm when npm is open.
// It is the only program that does so, and it stops at the first step that fails.
//
//   GITHUB_TOKEN=<word> node tools/release/publish.ts --in <folder> --list <checksum>
//
//   --in <folder>      what another program made: `frame-<number>.tgz`, `frame.json`, `files.json`, `files.json.sig`
//                      and `notes.md`
//   --list <checksum>  the SHA-256 of the `files.json` that somebody looked at, in 64 digits
//
// Everything is looked at before the first act, so a refusal leaves nothing behind. A run that broke off can leave
// a draft on GitHub, which only we see: the next run of the same number removes it.
//
// When GitHub has the release and only npm failed, the same call sends the file that lies beside the release to npm
// and makes no second release.
//
// It ends with 0, or with 1 and one sentence on standard error.

import { createHash, createPublicKey } from "node:crypto";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { readForm } from "./form.ts";
import { compare, majorOf } from "./number.ts";
import { outsideAt } from "./outside.ts";

/** A release on GitHub, or a draft of one. */
export type Release = {
  id: number;
  /** The name of its tag. A draft names one that does not stand yet. */
  tag: string;
  draft: boolean;
  text: string;
  /** What lies beside it, and the address of each file. */
  files: { name: string; url: string }[];
  /** The address that takes a new file, as GitHub names it. */
  upload: string;
};

/** Everything that is asked and done outside this computer. */
export interface Outside {
  /** The newest commit of `main`, asked now. */
  newestCommit(): Promise<string>;
  tags(): Promise<{ name: string; commit: string }[]>;
  /** The releases, and the drafts among them. */
  releases(): Promise<Release[]>;
  /** The versions of the package on npm. The error has the `code` of npm, `E404` for a package that npm does not know. */
  versions(): Promise<string[]>;
  fileOf(commit: string, path: string): Promise<Buffer>;
  /** The bytes of a file that lies beside a release. */
  fileBeside(url: string): Promise<Buffer>;

  removeDraft(draft: Release): Promise<void>;
  makeDraft(tag: string, commit: string, text: string): Promise<Release>;
  /** Lays a file beside a draft and gives the checksum that GitHub names for it, `sha256:` and 64 digits. */
  layBeside(
    draft: Release,
    name: string,
    bytes: Buffer,
  ): Promise<string | undefined>;
  /** Makes a draft public, which makes its tag. */
  makePublic(draft: Release): Promise<void>;
  /** Sends the package at an absolute path to npm. */
  sendToNpm(path: string): Promise<void>;
}

const CALL =
  "node tools/release/publish.ts --in <folder> --list <SHA-256 of files.json>";
const LIST = "files.json";
const FORM = "release/form.json";
const KEY = "release/key.pub";
/** The line in the text of a release from which a second run reads the integrity. */
const INTEGRITY = "Integrity: ";

const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

const integrityOf = (bytes: Buffer) =>
  `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

const packageOf = (number: string) => `frame-${number}.tgz`;

function isNumber(text: string): boolean {
  try {
    majorOf(text);
    return true;
  } catch {
    return false;
  }
}

/** What the folder holds, once the package and the list are those that were looked at. */
function readFolder(folder: string, list: string) {
  const again = "make the folder anew";
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    throw new Error(
      `The folder ${folder} cannot be read, so name the one with the package after --in.`,
    );
  }
  const read = (name: string) => {
    try {
      return readFileSync(join(folder, name));
    } catch {
      throw new Error(`${name} cannot be read in ${folder}, so ${again}.`);
    }
  };

  const packages = names.filter((name) => name.endsWith(".tgz"));
  if (packages.length !== 1)
    throw new Error(
      `The folder ${folder} has ${packages.length} packages and not one, so ${again}.`,
    );
  const [name] = packages;
  if (name.endsWith("-trial.tgz"))
    throw new Error(
      `${name} is only there to be tried out, so make a package that is no trial.`,
    );

  let made: { release?: unknown; commit?: unknown; integrity?: unknown } | null;
  try {
    made = JSON.parse(read("frame.json").toString());
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error(`frame.json in ${folder} is no JSON, so ${again}.`);
  }
  const { release: number, commit, integrity } = made ?? {};
  if (
    typeof number !== "string" ||
    !isNumber(number) ||
    typeof commit !== "string" ||
    !/^[0-9a-f]{40}$/.test(commit)
  )
    throw new Error(
      `frame.json in ${folder} names no number of a release or no whole commit, so ${again}.`,
    );
  if (name !== packageOf(number))
    throw new Error(
      `The package is called ${name} and frame.json speaks of ${packageOf(number)}, so ${again}.`,
    );

  const bytes = read(name);
  if (integrityOf(bytes) !== integrity)
    throw new Error(
      `${name} does not have the integrity that frame.json names, so ${again}.`,
    );
  const files = read(LIST);
  if (sha256(files) !== list)
    throw new Error(
      `${LIST} does not have the checksum that --list names, so look at this list and name its own checksum.`,
    );
  return {
    number,
    commit,
    integrity,
    path: resolve(folder, name),
    notes: read("notes.md").toString(),
    files: [
      { name, bytes },
      { name: LIST, bytes: files },
      { name: `${LIST}.sig`, bytes: read(`${LIST}.sig`) },
    ],
  };
}

/** A file of the commit, as `read` understands it. */
async function readOf<T>(
  outside: Outside,
  commit: string,
  path: string,
  read: (bytes: Buffer) => T,
): Promise<T> {
  let bytes: Buffer;
  try {
    bytes = await outside.fileOf(commit, path);
  } catch {
    throw new Error(
      `${path} cannot be read in the commit ${commit}, so fetch this commit, and if it lacks the file, bring it into main first.`,
    );
  }
  try {
    return read(bytes);
  } catch {
    throw new Error(
      `${path} in the commit ${commit} does not have its form, so mend it in main first.`,
    );
  }
}

/** The SHA-256 of the DER form of a public key in a PEM file. */
function checksumOfKey(bytes: Buffer): string {
  const pem = bytes.toString();
  // Node would also take a secret key here and make the public one from it.
  if (!pem.trimStart().startsWith("-----BEGIN PUBLIC KEY-----"))
    throw new Error("This is no public key.");
  return sha256(createPublicKey(pem).export({ type: "spki", format: "der" }));
}

/** Does one step. An error names it, and ends the run. */
async function step<T>(what: string, act: () => Promise<T>): Promise<T> {
  try {
    return await act();
  } catch (error) {
    const why = (error as Error).message.replace(/\.$/, "");
    throw new Error(`${what} failed, and no later step was tried: ${why}.`, {
      cause: error,
    });
  }
}

/** Sends the package to npm when npm is open and lacks the number, and gives the sentence at the end. */
async function goToNpm(
  onGitHub: string,
  isOpen: boolean,
  number: string,
  outside: Outside,
  send: () => Promise<void>,
): Promise<string> {
  if (!isOpen)
    return `${onGitHub}, and npm was asked nothing, because ${FORM} says that it is closed.`;
  let versions: string[];
  try {
    versions = await step("Asking npm for its versions", () =>
      outside.versions(),
    );
  } catch (error) {
    const { cause } = error as { cause?: { code?: unknown } };
    if (cause?.code !== "E404") throw error;
    return `${onGitHub}, and npm does not know this package yet, so a person sends the first one there.`;
  }
  if (versions.includes(number)) return `${onGitHub}, and npm has it already.`;
  await send();
  return `${onGitHub}, and now it is on npm too.`;
}

/** The public release of this tag, when it was made from this commit and with this list. */
async function releaseAgain(
  tag: { name: string; commit: string },
  commit: string,
  list: string,
  releases: Release[],
  outside: Outside,
): Promise<Release> {
  const release = releases.find(
    ({ tag: of, draft }) => !draft && of === tag.name,
  );
  const file = release?.files.find(({ name }) => name === LIST);
  if (
    release === undefined ||
    file === undefined ||
    tag.commit !== commit ||
    sha256(await outside.fileBeside(file.url)) !== list
  )
    throw new Error(
      `The tag ${tag.name} stands already without a public release of this commit and this list, so make a package from a newer commit.`,
    );
  return release;
}

/** Sends the package that lies beside a release to npm. */
async function sendAgain(
  release: Release,
  name: string,
  outside: Outside,
): Promise<void> {
  const bytes = await step(`Fetching ${name} from GitHub`, async () => {
    const file = release.files.find((file) => file.name === name);
    if (file === undefined) throw new Error("it does not lie there");
    return outside.fileBeside(file.url);
  });
  const integrity = release.text
    .split(/\r?\n/)
    .findLast((line) => line.startsWith(INTEGRITY))
    ?.slice(INTEGRITY.length)
    .trim();
  if (integrityOf(bytes) !== integrity)
    throw new Error(
      `${name} beside the release ${release.tag} does not have the integrity that the text there names, so nothing was sent to npm and a person has to look at it.`,
    );
  const folder = mkdtempSync(join(tmpdir(), "frame-publish-"));
  try {
    const path = resolve(folder, name);
    writeFileSync(path, bytes);
    await step("Sending the package to npm", () => outside.sendToNpm(path));
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Makes the package in the folder public and gives the sentence at the end. */
export async function publish(
  folder: string,
  list: string,
  outside: Outside,
): Promise<string> {
  const { number, commit, integrity, path, notes, files } = readFolder(
    folder,
    list,
  );
  const tag = `v${number}`;
  const isNpmOpen = async () =>
    (await readOf(outside, commit, FORM, (bytes) => readForm(bytes.toString())))
      .npm === "open";

  const tags = await outside.tags();
  const standing = tags.find(({ name }) => name === tag);
  if (standing !== undefined) {
    const release = await releaseAgain(
      standing,
      commit,
      list,
      await outside.releases(),
      outside,
    );
    return goToNpm(
      `The release ${tag} was public on GitHub already`,
      await isNpmOpen(),
      number,
      outside,
      () => sendAgain(release, packageOf(number), outside),
    );
  }

  const highest = tags
    .filter(({ name }) => name.startsWith("v") && isNumber(name.slice(1)))
    .map(({ name }) => name.slice(1))
    .sort(compare)
    .at(-1);
  if (highest !== undefined && compare(number, highest) <= 0)
    throw new Error(
      `The number ${number} is not above ${highest}, the highest one that stands, so make a package from a newer commit.`,
    );
  if ((await outside.newestCommit()) !== commit)
    throw new Error(
      `The commit ${commit} is not the newest one of main, so make a package from that one.`,
    );
  const isOpen = await isNpmOpen();
  const key = await readOf(outside, commit, KEY, checksumOfKey);
  const text = [
    notes.trimEnd(),
    "",
    `Number: ${number}`,
    `Commit: ${commit}`,
    `${INTEGRITY}${integrity}`,
    `SHA-256 of the key: ${key}`,
  ].join("\n");
  // What a broken run left behind. It has no tag, and nobody outside saw it.
  const left = (await outside.releases()).filter(
    (release) => release.draft && release.tag === tag,
  );

  for (const draft of left)
    await step(`Removing the old draft of ${tag}`, () =>
      outside.removeDraft(draft),
    );
  const draft = await step(`Making the draft of ${tag}`, () =>
    outside.makeDraft(tag, commit, text),
  );
  for (const { name, bytes } of files)
    await step(`Laying ${name} beside the draft`, async () => {
      const digest = await outside.layBeside(draft, name, bytes);
      if (digest !== `sha256:${sha256(bytes)}`)
        throw new Error("GitHub names another checksum for it than ours");
    });
  await step(`Making the release ${tag} public`, () =>
    outside.makePublic(draft),
  );
  return goToNpm(
    `The release ${tag} is public on GitHub`,
    isOpen,
    number,
    outside,
    () => step("Sending the package to npm", () => outside.sendToNpm(path)),
  );
}

/** The folder and the checksum that the call names. */
function readCall(words: string[]): { folder: string; list: string } {
  try {
    const { in: folder, list } = parseArgs({
      args: words,
      options: { in: { type: "string" }, list: { type: "string" } },
    }).values;
    if (folder && list) return { folder, list };
  } catch {
    // It is refused below, like a call without one of the two.
  }
  throw new Error(`It is called like this: ${CALL}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { folder, list } = readCall(process.argv.slice(2));
    console.log(await publish(folder, list, outsideAt()));
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
