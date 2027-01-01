// Says whether the files of a copy are those of its release, and names each one that differs.
// It reads and compares: it never writes and never asks the network.
//
//   node tools/check-release.mjs [<folder>] [--list <files.json>] [--key <key.pub>] [--package]
//
// A release is a folder, the package: the files of a project, and beside them the folder `release` with the list
// `release/files.json` and its signature `release/files.json.sig`. A project is the package without that folder.
//
//   <folder>             the project to look at; what its merchant changed in their own places is told apart
//   --package            looks at a package, in <folder> or else the one in which this program lies:
//                        every file of its list has to be there as it was released, and no other
//   --list <files.json>  the list to compare with. Without it: for a project the one of the package in which this
//                        program lies, for a package its own. The signature is the file with .sig behind that name
//   --key <key.pub>      the public key, a PEM file of the kind ed25519: a list that was not signed with it is refused.
//                        Without a key the signature is not looked at, and the answer says so
//
// A package that was changed can bring a changed program with it: whoever does not trust a package yet asks the program
// of the repository of Frame about it, with `node tools/check-release.mjs <folder> --package`.
//
// It ends with one of three statuses:
//
//   0  no file differs; files that the merchant changed in their own places change nothing about that
//   1  a file differs
//   2  nothing can be said: the list, the signature or the key is not good or cannot be read, the folder is not there,
//      or the call is wrong. One sentence on standard error says which

import { createHash, createPublicKey, verify } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const CALL =
  "node tools/check-release.mjs [<folder>] [--list <files.json>] [--key <key.pub>] [--package]";

/** The list in a package. It names every file there but itself and its signature. */
const LIST = "release/files.json";

/** A workspace writes its own number into this file, so in a project it only has to be there. */
const LIVE_VERSION = ".forgecart/live-version.json";

/** What comes into a project by working with it: packages, builds, settings and the history of git. */
const PASSED_OVER =
  /^(\.git|node_modules|\.pnpm-store|\.next|\.nx|out|dist|coverage|test-results|\.logs|\.trial|\.forgecart|\.idea|\.vscode|\.DS_Store|\.env(\..*)?|.*\.tsbuildinfo|next-env\.d\.ts|.*\.log)$/s;

/** The same in the top folder alone: the record of a project, and the folder that only a package has. */
const PASSED_OVER_AT_THE_TOP = ["frame-release.json", "release"];

/** Why nothing can be said about the files, as one sentence. */
class Refusal extends Error {}

/** A text on one line: a sign that would begin a new one or steer the terminal is written as its number. */
function shown(text) {
  return text.replace(
    /[\p{Cc}\p{Zl}\p{Zp}]/gu,
    (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/** What `look` gives for the file or folder at `path`. */
function reading(what, path, look) {
  try {
    return look(path);
  } catch (error) {
    throw new Refusal(
      error.code === "ENOENT"
        ? `There is no ${what} at ${path}.`
        : `The ${what} ${path} cannot be read (${error.code ?? error.message}).`,
    );
  }
}

/** The folder, the list and the key that the call names. */
function readCall(words) {
  let call;
  try {
    call = parseArgs({
      args: words,
      allowPositionals: true,
      options: {
        list: { type: "string" },
        key: { type: "string" },
        package: { type: "boolean" },
      },
    });
  } catch {
    throw new Refusal(`It is called like this: ${CALL}`);
  }
  const { values, positionals } = call;
  const isPackage = values.package === true;
  if (positionals.length > 1 || (positionals.length === 0 && !isPackage))
    throw new Refusal(`It is called like this: ${CALL}`);
  const own = join(dirname(fileURLToPath(import.meta.url)), "..");
  const folder = positionals[0] ?? own;
  return {
    folder,
    isPackage,
    list: values.list ?? join(isPackage ? folder : own, LIST),
    key: values.key,
  };
}

function readList(path) {
  try {
    return readFileSync(path);
  } catch (error) {
    throw new Refusal(
      error.code === "ENOENT"
        ? `There is no list at ${path}: name one with --list <files.json>.`
        : `The list ${path} cannot be read (${error.code ?? error.message}): name another with --list <files.json>.`,
    );
  }
}

/** Refuses the list unless the signature at `signaturePath` was made over these very bytes with the key at `keyPath`. */
function checkSignature(bytes, signaturePath, keyPath) {
  const pem = reading("key", keyPath, (path) => readFileSync(path, "utf8"));
  let key;
  try {
    // Node would also take a secret key here and make the public one from it.
    if (pem.trimStart().startsWith("-----BEGIN PUBLIC KEY-----"))
      key = createPublicKey(pem);
  } catch {
    // It stays without a key and is refused below.
  }
  if (key?.asymmetricKeyType !== "ed25519")
    throw new Refusal(
      `The key ${keyPath} is no public key of the kind ed25519 in a PEM file.`,
    );

  const text = reading("signature", signaturePath, (path) =>
    readFileSync(path, "latin1"),
  );
  // 64 bytes in base64. Node passes over wrong signs without a word, so the form is looked at first.
  if (!/^[A-Za-z0-9+/]{86}==\r?\n?$/.test(text))
    throw new Refusal(
      `The signature ${signaturePath} is not one line of base64 with 64 bytes.`,
    );
  if (!verify(null, bytes, key, Buffer.from(text, "base64")))
    throw new Refusal(
      `The signature ${signaturePath} does not fit: the list was changed, or another key signed it.`,
    );
}

/** Whether a path leads to a place in the folder and is written in the one way there is for it. */
function isPath(path) {
  return (
    typeof path === "string" &&
    !path.includes("\\") &&
    path
      .split("/")
      .every((part) => part !== "" && part !== "." && part !== "..")
  );
}

/** The list, once every part of it has the right form. */
function parseList(bytes, listPath) {
  let list;
  try {
    list = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Refusal(`The list ${listPath} is no JSON.`);
  }
  if (
    typeof list?.release !== "string" ||
    typeof list.sdk !== "string" ||
    !Array.isArray(list.places) ||
    !Array.isArray(list.files)
  )
    throw new Refusal(`The list ${listPath} does not have the form of a list.`);

  for (const place of list.places) {
    if (typeof place !== "string" || !isPath(place.replace(/\/$/, "")))
      throw new Refusal(
        `The list ${listPath} names a place that is no path in the folder: ${JSON.stringify(place)}.`,
      );
  }
  const files = new Map();
  for (const file of list.files) {
    if (!isPath(file?.path))
      throw new Refusal(
        `The list ${listPath} names a file that is no path in the folder: ${JSON.stringify(file?.path)}.`,
      );
    if (files.has(file.path))
      throw new Refusal(`The list ${listPath} names ${file.path} twice.`);
    if (
      typeof file.sha256 !== "string" ||
      !/^[0-9a-f]{64}$/.test(file.sha256) ||
      !Number.isSafeInteger(file.bytes) ||
      file.bytes < 0 ||
      typeof file.kept !== "boolean"
    )
      throw new Refusal(
        `The list ${listPath} has a hash, a size or a mark of another form at ${file.path}.`,
      );
    files.set(file.path, file);
  }
  return {
    release: list.release,
    places: list.places.map((place) => place.replace(/\/$/, "")),
    files,
  };
}

/**
 * What stands in the folder, by its path: true for a plain file, false for a link and whatever else is none.
 * Folders are walked through and not named, and a link is never followed. `passesOver` says of a path, and of whether
 * the folder around it is passed over already, that it is passed over unless the list names it or a file below it.
 */
function walk(top, named, passesOver) {
  const found = new Map();
  const walkFolder = (folder, isPassedOver) => {
    for (const entry of reading("folder", join(top, folder), (path) =>
      readdirSync(path, { withFileTypes: true }),
    )) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      const passed = isPassedOver || passesOver(path, entry.name);
      if (passed && !named.has(path)) continue;
      if (entry.isDirectory()) walkFolder(path, passed);
      else found.set(path, entry.isFile());
    }
  };
  walkFolder("", false);
  return found;
}

/** Whether the file at `path` has the size and the bytes that the list gives. */
function fits(path, { bytes, sha256 }) {
  return reading(
    "file",
    path,
    () =>
      lstatSync(path).size === bytes &&
      createHash("sha256").update(readFileSync(path)).digest("hex") === sha256,
  );
}

/** How many files of the list fit, and the lines about those that do not. */
function compare(folder, isPackage, { places, files }) {
  const listed = new Map(files);
  // A project begins without the folder `release`.
  if (!isPackage)
    for (const path of files.keys())
      if (path.startsWith("release/")) listed.delete(path);

  // The files of the list and every folder on the way to them.
  const named = new Set();
  for (const path of listed.keys())
    for (
      let end = path.length;
      end !== -1;
      end = path.lastIndexOf("/", end - 1)
    )
      named.add(path.slice(0, end));

  const found = walk(
    folder,
    named,
    (path, name) =>
      !isPackage &&
      (PASSED_OVER.test(name) || PASSED_OVER_AT_THE_TOP.includes(path)),
  );
  if (isPackage)
    for (const path of [LIST, `${LIST}.sig`])
      if (found.get(path) === true && !listed.has(path)) found.delete(path);

  const faults = { changed: [], missing: [], added: [] };
  for (const [path, file] of listed) {
    if (!found.has(path)) faults.missing.push(path);
    else if (
      !found.get(path) ||
      ((isPackage || path !== LIVE_VERSION) && !fits(join(folder, path), file))
    )
      faults.changed.push(path);
  }
  for (const path of found.keys())
    if (!listed.has(path)) faults.added.push(path);

  const isYours = (path) =>
    !isPackage &&
    (listed.get(path)?.kept === true ||
      places.some((place) => path === place || path.startsWith(`${place}/`)));
  const differ = [];
  const yours = [];
  for (const [what, paths] of Object.entries(faults))
    for (const path of paths.sort())
      if (isYours(path)) yours.push(`yours, ${what}: ${path}`);
      else differ.push(`${what}: ${path}`);
  return {
    fit: listed.size - faults.changed.length - faults.missing.length,
    differ,
    yours,
  };
}

function main() {
  const call = readCall(process.argv.slice(2));
  if (!reading("folder", call.folder, (path) => statSync(path)).isDirectory())
    throw new Refusal(`${call.folder} is no folder.`);

  // Read once: what was signed is what is parsed.
  const bytes = readList(call.list);
  if (call.key !== undefined)
    checkSignature(bytes, `${call.list}.sig`, call.key);
  const list = parseList(bytes, call.list);

  const { fit, differ, yours } = compare(call.folder, call.isPackage, list);
  console.log(
    [
      `Release ${list.release}`,
      call.key === undefined
        ? "The signature was not looked at: no key was named."
        : "The signature fits the key.",
      ...differ,
      ...yours,
      `${fit} files fit, ${differ.length} differ, ${yours.length} are yours.`,
    ]
      .map(shown)
      .join("\n"),
  );
  process.exitCode = differ.length > 0 ? 1 : 0;
}

try {
  main();
} catch (error) {
  console.error(
    shown(
      error instanceof Refusal
        ? error.message
        : `The files could not be compared: ${error.message}`,
    ),
  );
  process.exitCode = 2;
}
