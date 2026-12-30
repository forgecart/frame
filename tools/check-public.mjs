// Everybody can read this repository, and what was pushed once cannot be taken back.
// This check looks through every tracked file for things that must never be in it: keys, passwords and addresses of private networks.
//
//   node tools/check-public.mjs

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Files that hold keys or the settings of one machine, by name. */
const FILES = [
  {
    what: "a file with settings of one machine",
    form: /(^|\/)\.env(\.(?!example$)[^/]+)?$/,
  },
  {
    what: "a file with a key",
    form: /\.(pem|key|p12|pfx|jks|keystore)$|(^|\/)id_(rsa|ed25519|ecdsa)$/,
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

/** What is wrong with one file, as lines that name the place and never repeat what was found. */
export function faultsOf(path, text) {
  const faults = FILES.filter(({ form }) => form.test(path)).map(
    ({ what }) => `${path}: ${what}`,
  );
  for (const [index, line] of text.split("\n").entries()) {
    for (const { what, form } of TEXTS) {
      if (form.test(line)) faults.push(`${path}:${index + 1}: ${what}`);
    }
  }
  return faults;
}

function main() {
  const paths = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  const faults = paths.flatMap((path) =>
    faultsOf(path, readFileSync(path, "utf8")),
  );
  if (faults.length > 0) {
    console.error(
      `This must not be in a public repository:\n${faults.join("\n")}`,
    );
    process.exit(1);
  }
  console.log(`${paths.length} files, nothing in them that must stay private.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
