import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { faultsOf, textOf, wordsOf } from "./check-public.mjs";

// Each example is put together here, so that this file does not hold the form it speaks of.
const long = "a1B2c3D4e5".repeat(4);
const examples = {
  "a private key": ["-----BEGIN RSA PRIVATE", "KEY-----"].join(" "),
  "a key of ForgeCart": ["fc", "v1", long].join("_"),
  "a token of GitHub": ["ghp", long].join("_"),
  "a token of npm": ["npm", long].join("_"),
  "a key of Anthropic or OpenAI": ["sk", "ant", long].join("-"),
  "a key of Stripe": ["sk", "live", long].join("_"),
  "a key of Google": "AI" + "za" + long.slice(0, 35),
  "a key of Amazon": "AK" + "IA" + "ABCDEFGHIJKLMNOP",
  "a signed token": ["ey" + "J" + long, "ey" + "J" + long, "x"].join("."),
  "a password in an address": ["postgres://shop:", "word@db/shop"].join(""),
  "an address of a private network": [192, 168, 1, 20].join("."),
};

for (const [what, text] of Object.entries(examples)) {
  test(`finds ${what}, says where and does not repeat it`, () => {
    assert.deepEqual(
      faultsOf("apps/one.ts", `const a = 1;\nconst b = "${text}";`),
      [`apps/one.ts:2: ${what}`],
    );
  });
}

test("finds files that hold keys by their name", () => {
  assert.equal(faultsOf("apps/shop/.env.local", "").length, 1);
  assert.equal(faultsOf("keys/server.pem", "").length, 1);
  assert.deepEqual(
    faultsOf("apps/shop/.env.example", "ENGINE_URL=https://example.com"),
    [],
  );
});

test("finds a picture outside of the folders for them", () => {
  for (const path of [
    "page.png",
    "pictures/toast--info--light--phone.png",
    "apps/dashboard/src/logo.SVG",
    "packages/ui/browser/today.jpeg",
    "docs/packages/ui/public/logo.svg",
  ])
    assert.equal(faultsOf(path, "").length, 1, path);
  for (const path of [
    "apps/dashboard/public/favicon.svg",
    "packages/ui/browser/pictures/toast--info--light--phone.png",
  ])
    assert.deepEqual(faultsOf(path, ""), []);
});

test("reads the remarks in a picture and leaves out its packed pixels", () => {
  const piece = (kind, text) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(text.length);
    return Buffer.concat([length, Buffer.from(`${kind}${text}sum.`)]);
  };
  const picture = (...pieces) =>
    Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), ...pieces]);
  const path = "packages/ui/browser/pictures/toast--info--light--phone.png";
  const words = [/harbour/gi];
  const pixels = piece("IDAT", "a harbour by chance");
  const end = piece("IEND", "");
  const faults = (file) => faultsOf(path, textOf(file), words);

  assert.deepEqual(faults(picture(pixels, end)), []);
  for (const file of [
    picture(piece("tEXt", "Author harbour"), pixels, end),
    picture(pixels, end, Buffer.from("and the harbour behind the end")),
    Buffer.from("a harbour in a file that is no picture"),
  ])
    assert.equal(faults(file).length, 1);
});

test("lets ordinary code and words pass", () => {
  const text =
    'import { Button } from "@forgecart/ui";\nfetch("https://example.com:8443/a@b");\nconst version = "10.34.10";';
  assert.deepEqual(faultsOf("apps/one.ts", text), []);
});

test("finds a private word of the list in a file and in its name, and never repeats it", () => {
  const words = wordsOf("# our names\n\nblue-?harbour\nnumber \\d+\n");
  assert.deepEqual(
    faultsOf(
      "apps/BlueHarbour/one.ts",
      "// made for blue-harbour\nconst a = 1;\n// see number 12",
      words,
    ),
    [
      "apps/…/one.ts: a private word in its name",
      "apps/…/one.ts:1: a private word",
      "apps/…/one.ts:3: a private word",
    ],
  );
  assert.deepEqual(faultsOf("apps/one.ts", "// a harbour, number", words), []);
});

test("refuses a list of private words that would find nothing", () => {
  assert.throws(() => wordsOf("# only a remark\n"), {
    message: "The list of private words is empty.",
  });
  assert.throws(() => wordsOf("harbour\n(blue"), {
    message: "Line 2 of the list of private words is no regular expression.",
  });
});

test("reads the list that FRAME_PRIVATE_WORDS names", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "frame-public-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const list = join(folder, "words.txt");
  writeFileSync(list, "harbour\n");
  const repository = join(folder, "repository");
  execFileSync("git", ["init", "--quiet", repository]);
  writeFileSync(join(repository, "one.ts"), "const a = 1;\n// the Harbour\n");
  execFileSync("git", ["add", "one.ts"], { cwd: repository });
  const run = (env, ...files) =>
    spawnSync(
      process.execPath,
      [join(import.meta.dirname, "check-public.mjs"), ...files],
      { cwd: repository, encoding: "utf8", env: { ...process.env, ...env } },
    );

  const found = run({ FRAME_PRIVATE_WORDS: list });
  assert.equal(
    found.stderr,
    "This must not be in a public repository:\none.ts:2: a private word\n",
  );
  assert.equal(found.status, 1);
  assert.equal(
    run({ FRAME_PRIVATE_WORDS: join(folder, "none.txt") }).status,
    1,
  );
  assert.equal(run({ FRAME_PRIVATE_WORDS: undefined }).status, 0);

  // Named files alone, tracked or not.
  writeFileSync(join(repository, "title"), "feat: a page\nfor the harbour\n");
  writeFileSync(join(repository, "two.ts"), "const b = 2;\n");
  assert.equal(
    run({ FRAME_PRIVATE_WORDS: list }, "two.ts", "title").stderr,
    "This must not be in a public repository:\ntitle:2: a private word\n",
  );
  assert.equal(run({ FRAME_PRIVATE_WORDS: list }, "two.ts").status, 0);
});
