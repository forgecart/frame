import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { test, type TestContext } from "node:test";

import { publish, type Outside, type Release } from "./publish.ts";

const NUMBER = "1.20270112093005.0";
const TAG = `v${NUMBER}`;
const PACKAGE = `frame-${NUMBER}.tgz`;
const COMMIT = "a".repeat(40);
const OTHER_COMMIT = "b".repeat(40);
const BYTES = Buffer.from("the bytes of the package");
const LIST = Buffer.from('{"files":[]}\n');
const SIGNATURE = Buffer.from("signature\n");

const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
const CHECKSUM = sha256(LIST);
const INTEGRITY = `sha512-${createHash("sha512").update(BYTES).digest("base64")}`;

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const KEY = publicKey.export({ type: "spki", format: "pem" }).toString();
const SECRET = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const TEXT = [
  "What is new.",
  "",
  `Number: ${NUMBER}`,
  `Commit: ${COMMIT}`,
  `Integrity: ${INTEGRITY}`,
  `SHA-256 of the key: ${sha256(publicKey.export({ type: "spki", format: "der" }))}`,
].join("\n");

const formWith = (npm: "closed" | "open") =>
  JSON.stringify({ major: 1, npm, kept: [], left_out: [], scripts: [] });

function folderWithPackage(t: TestContext): string {
  const folder = mkdtempSync(join(tmpdir(), "frame-made-"));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const [name, text] of Object.entries({
    [PACKAGE]: BYTES,
    "frame.json": JSON.stringify({
      release: NUMBER,
      commit: COMMIT,
      integrity: INTEGRITY,
      files: 0,
      bytes: BYTES.length,
    }),
    "files.json": LIST,
    "files.json.sig": SIGNATURE,
    "notes.md": "What is new.\n",
  }))
    writeFileSync(join(folder, name), text);
  return folder;
}

const draftOf = (tag: string, id: number): Release => ({
  id,
  tag,
  draft: true,
  text: "",
  files: [],
  upload: "",
});

/** A GitHub and an npm that only keep what they are told, and write down in order what was called. */
function standIn() {
  const calls: string[] = [];
  const sent: { path: string; bytes: Buffer }[] = [];
  const beside = new Map<string, Buffer>();
  const world = {
    calls,
    /** The calls that change something outside. */
    acts: () => calls.filter((call) => !call.startsWith("ask ")),
    sent,
    beside,
    newest: COMMIT,
    tags: [] as { name: string; commit: string }[],
    releases: [] as Release[],
    /** The versions on npm, or the code of its error. */
    npm: ["1.20270101000000.0"] as string[] | string,
    files: {
      "release/form.json": formWith("closed"),
      "release/key.pub": KEY,
    } as Record<string, string>,
    /** The act that fails. */
    fails: undefined as string | undefined,
    /** The name of the file for which GitHub names a checksum that is not ours, and this checksum. */
    digest: undefined as { name: string; is: string | undefined } | undefined,
  };
  const called = (call: string) => {
    calls.push(call);
    if (call === world.fails) throw new Error("the line broke.");
  };
  const outside: Outside = {
    newestCommit: async () => {
      called("ask main");
      return world.newest;
    },
    tags: async () => {
      called("ask tags");
      return world.tags;
    },
    releases: async () => {
      called("ask releases");
      return world.releases;
    },
    versions: async () => {
      called("ask npm");
      if (typeof world.npm === "string")
        throw Object.assign(new Error(`npm said ${world.npm}.`), {
          code: world.npm,
        });
      return world.npm;
    },
    fileOf: async (commit, path) => {
      called(`ask ${path}`);
      assert.equal(commit, COMMIT);
      if (!Object.hasOwn(world.files, path)) throw new Error("no such file");
      return Buffer.from(world.files[path]);
    },
    fileBeside: async (url) => {
      called(`ask ${url}`);
      const bytes = beside.get(url);
      assert.ok(bytes);
      return bytes;
    },
    removeDraft: async ({ id }) => {
      called(`remove ${id}`);
      world.releases = world.releases.filter((release) => release.id !== id);
    },
    makeDraft: async (tag, commit, text) => {
      called(`draft ${tag} ${commit}`);
      const draft = { ...draftOf(tag, 100), text };
      world.releases.push(draft);
      return draft;
    },
    layBeside: async (draft, name, bytes) => {
      called(`lay ${name}`);
      const url = `${draft.id}/${name}`;
      draft.files.push({ name, url });
      beside.set(url, bytes);
      return world.digest?.name === name
        ? world.digest.is
        : `sha256:${sha256(bytes)}`;
    },
    makePublic: async (draft) => {
      called(`public ${draft.id}`);
      draft.draft = false;
      world.tags.push({ name: draft.tag, commit: COMMIT });
    },
    sendToNpm: async (path) => {
      called("npm");
      sent.push({ path, bytes: readFileSync(path) });
    },
  };
  return { world, outside };
}

type World = ReturnType<typeof standIn>["world"];

const DRAFT_TO_PUBLIC = [
  `draft ${TAG} ${COMMIT}`,
  `lay ${PACKAGE}`,
  "lay files.json",
  "lay files.json.sig",
  "public 100",
];

/** One sentence: no second line, and one full stop, at its end. */
const isSentence = (text: string) =>
  /^[^\n]+\.$/.test(text) && !/\. /.test(text);

test("FRLS-0062 a package that is not the one that was looked at, an old commit and a number that stands make no release", async (t) => {
  const made = (change: object) => (folder: string) => {
    const path = join(folder, "frame.json");
    writeFileSync(
      path,
      JSON.stringify({ ...JSON.parse(readFileSync(path, "utf8")), ...change }),
    );
  };
  const changed = Buffer.from(BYTES);
  changed[3] ^= 1;
  /** A public release of this number, as far as GitHub tells of it. */
  const stands = (world: World, commit: string, list = LIST) => {
    world.tags.push({ name: TAG, commit });
    world.beside.set("7/files.json", list);
    world.releases.push({
      ...draftOf(TAG, 7),
      draft: false,
      text: TEXT,
      files: [{ name: "files.json", url: "7/files.json" }],
    });
  };
  const rows: {
    what: string;
    says: RegExp;
    folder?: (folder: string) => void;
    world?: (world: World) => void;
    list?: string;
  }[] = [
    {
      what: "a trial",
      folder: (folder) =>
        renameSync(
          join(folder, PACKAGE),
          join(folder, `frame-${NUMBER}-trial.tgz`),
        ),
      says: /tried out/,
    },
    {
      what: "two packages",
      folder: (folder) =>
        writeFileSync(join(folder, "frame-1.20270112093006.0.tgz"), BYTES),
      says: /has 2 packages/,
    },
    {
      what: "no package",
      folder: (folder) => rmSync(join(folder, PACKAGE)),
      says: /has 0 packages/,
    },
    {
      what: "a package of another number",
      folder: (folder) =>
        renameSync(
          join(folder, PACKAGE),
          join(folder, "frame-1.20270112093006.0.tgz"),
        ),
      says: /frame\.json speaks of/,
    },
    {
      what: "one changed byte",
      folder: (folder) => writeFileSync(join(folder, PACKAGE), changed),
      says: /the integrity that frame\.json names/,
    },
    {
      what: "another integrity in frame.json",
      folder: made({ integrity: "sha512-" }),
      says: /the integrity that frame\.json names/,
    },
    {
      what: "no number in frame.json",
      folder: made({ release: "1.0.0" }),
      says: /no number/,
    },
    {
      what: "half a commit in frame.json",
      folder: made({ commit: COMMIT.slice(0, 12) }),
      says: /no whole commit/,
    },
    {
      what: "a frame.json that is none",
      folder: (folder) => writeFileSync(join(folder, "frame.json"), "{"),
      says: /is no JSON/,
    },
    {
      what: "a folder without the signature",
      folder: (folder) => rmSync(join(folder, "files.json.sig")),
      says: /files\.json\.sig cannot be read/,
    },
    {
      what: "a list with another checksum",
      folder: (folder) => writeFileSync(join(folder, "files.json"), "{}"),
      says: /the checksum that --list names/,
    },
    {
      what: "another checksum after --list",
      list: sha256(BYTES),
      says: /the checksum that --list names/,
    },
    {
      what: "an old commit",
      world: (world) => (world.newest = OTHER_COMMIT),
      says: /not the newest one of main/,
    },
    {
      what: "a number below the highest tag",
      world: (world) =>
        world.tags.push(
          // As a text this one comes last, and it is the lowest.
          { name: "v1.20261231000000.0", commit: OTHER_COMMIT },
          { name: "v10.20260101000000.0", commit: OTHER_COMMIT },
          { name: "v9.20260101000000.0", commit: OTHER_COMMIT },
        ),
      says: /not above 10\.20260101000000\.0/,
    },
    {
      what: "a tag that stands without a release",
      world: (world) => world.tags.push({ name: TAG, commit: COMMIT }),
      says: /stands already/,
    },
    {
      what: "a tag that stands beside a draft",
      world: (world) => {
        stands(world, COMMIT);
        world.releases[0].draft = true;
      },
      says: /stands already/,
    },
    {
      what: "a release of another commit",
      world: (world) => stands(world, OTHER_COMMIT),
      says: /stands already/,
    },
    {
      what: "a release with another list",
      world: (world) => stands(world, COMMIT, Buffer.from("{}")),
      says: /stands already/,
    },
    {
      what: "a commit without the key",
      world: (world) => delete world.files["release/key.pub"],
      says: /release\/key\.pub cannot be read/,
    },
    {
      what: "a secret key in the place of the public one",
      world: (world) => (world.files["release/key.pub"] = SECRET),
      says: /release\/key\.pub .* does not have its form/,
    },
    {
      what: "a commit without the form",
      world: (world) => delete world.files["release/form.json"],
      says: /release\/form\.json cannot be read/,
    },
  ];
  for (const { what, says, folder: change, world: set, list } of rows)
    await t.test(what, async (t) => {
      const folder = folderWithPackage(t);
      change?.(folder);
      const { world, outside } = standIn();
      world.files["release/form.json"] = formWith("open");
      set?.(world);
      await assert.rejects(
        publish(folder, list ?? CHECKSUM, outside),
        ({ message }: Error) => {
          assert.match(message, says);
          assert.ok(isSentence(message), message);
          return true;
        },
      );
      assert.deepEqual(world.acts(), []);
      assert.deepEqual(world.sent, []);
    });

  await t.test("as a program it ends with 1 and the sentence", (t) => {
    const folder = folderWithPackage(t);
    writeFileSync(join(folder, PACKAGE), changed);
    // Without the word for GitHub it could not get further than the folder.
    const { GITHUB_TOKEN: _, ...env } = process.env;
    for (const [words, says] of [
      [["--in", folder, "--list", CHECKSUM], /^frame-.* the integrity .*\.\n$/],
      [["--in", folder], /^It is called like this: .*\n$/],
      [["--colour", "red"], /^It is called like this: .*\n$/],
    ] as const) {
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "publish.ts"), ...words],
        { env, encoding: "utf8" },
      );
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.match(stderr, says);
    }
  });
});

test("FRLS-0063 a release is a draft with its files before it is public, and npm comes last", async (t) => {
  await t.test("npm is closed", async (t) => {
    const { world, outside } = standIn();
    // A tag that is no number of a release says nothing.
    world.tags.push(
      { name: "v99", commit: OTHER_COMMIT },
      { name: "99.20270112093005.0", commit: OTHER_COMMIT },
      { name: "v1.20270112093004.0", commit: OTHER_COMMIT },
    );
    const sentence = await publish(folderWithPackage(t), CHECKSUM, outside);
    assert.ok(isSentence(sentence), sentence);
    assert.match(sentence, /is public on GitHub, and npm was asked nothing/);
    assert.deepEqual(world.acts(), DRAFT_TO_PUBLIC);
    assert.ok(!world.calls.includes("ask npm"));
    const [release] = world.releases;
    assert.equal(release.text, TEXT);
    assert.deepEqual(
      release.files.map(({ url }) => world.beside.get(url)),
      [BYTES, LIST, SIGNATURE],
    );
  });

  await t.test("npm is open, and an old draft is there", async (t) => {
    const { world, outside } = standIn();
    world.files["release/form.json"] = formWith("open");
    world.releases.push(draftOf("v1.20270112093006.0", 5), draftOf(TAG, 6), {
      ...draftOf("v1.20270101000000.0", 7),
      draft: false,
    });
    const folder = folderWithPackage(t);
    // The folder may be named from where the program is started.
    const sentence = await publish(
      relative(process.cwd(), folder),
      CHECKSUM,
      outside,
    );
    assert.match(sentence, /is public on GitHub, and now it is on npm too\.$/);
    assert.deepEqual(world.acts(), ["remove 6", ...DRAFT_TO_PUBLIC, "npm"]);
    assert.deepEqual(world.sent, [
      { path: join(folder, PACKAGE), bytes: BYTES },
    ]);
    assert.ok(isAbsolute(world.sent[0].path));
  });
});

test("a step that fails ends the run, and no later step is tried", async (t) => {
  const acts = ["remove 6", ...DRAFT_TO_PUBLIC, "npm"];
  const names = [
    /^Removing the old draft/,
    /^Making the draft/,
    /^Laying frame-.*\.tgz beside/,
    /^Laying files\.json beside/,
    /^Laying files\.json\.sig beside/,
    /^Making the release .* public/,
    /^Sending the package to npm/,
  ];
  const start = () => {
    const { world, outside } = standIn();
    world.files["release/form.json"] = formWith("open");
    world.releases.push(draftOf(TAG, 6));
    return { world, outside };
  };
  for (const [index, act] of acts.entries())
    await t.test(act, async (t) => {
      const { world, outside } = start();
      world.fails = act;
      await assert.rejects(
        publish(folderWithPackage(t), CHECKSUM, outside),
        ({ message }: Error) => {
          assert.match(message, names[index]);
          assert.match(message, /: the line broke\.$/);
          assert.ok(isSentence(message), message);
          return true;
        },
      );
      assert.deepEqual(world.acts(), acts.slice(0, index + 1));
    });

  for (const name of [PACKAGE, "files.json", "files.json.sig"])
    for (const is of [`sha256:${"0".repeat(64)}`, undefined])
      await t.test(`GitHub names ${is} for ${name}`, async (t) => {
        const { world, outside } = start();
        world.digest = { name, is };
        await assert.rejects(
          publish(folderWithPackage(t), CHECKSUM, outside),
          ({ message }: Error) =>
            message.startsWith(`Laying ${name} beside`) &&
            message.includes("another checksum"),
        );
        assert.equal(world.acts().at(-1), `lay ${name}`);
        assert.ok(world.releases.every(({ draft }) => draft));
      });
});

test("a second run after a failed npm sends the same file and makes no second release", async (t) => {
  /** GitHub has the release, and npm failed. */
  const afterFailure = async (t: TestContext) => {
    const { world, outside } = standIn();
    world.files["release/form.json"] = formWith("open");
    world.fails = "npm";
    const folder = folderWithPackage(t);
    await assert.rejects(publish(folder, CHECKSUM, outside), /npm failed/);
    world.fails = undefined;
    world.calls.length = 0;
    return { world, again: () => publish(folder, CHECKSUM, outside) };
  };

  for (const newest of [COMMIT, OTHER_COMMIT])
    await t.test(`the newest commit is ${newest.slice(0, 7)}`, async (t) => {
      const { world, again } = await afterFailure(t);
      world.newest = newest;
      assert.match(await again(), /was public .* already, and now .* npm too/);
      assert.deepEqual(world.acts(), ["npm"]);
      assert.ok(world.calls.includes(`ask 100/${PACKAGE}`));
      const [{ path, bytes }] = world.sent;
      assert.ok(isAbsolute(path) && path.endsWith(`/${PACKAGE}`));
      assert.deepEqual(bytes, BYTES);
      // What was fetched does not stay on the computer.
      assert.throws(() => readFileSync(path), { code: "ENOENT" });
      assert.equal(world.releases.length, 1);
    });

  await t.test("npm has the number already, or is closed", async (t) => {
    const { world, again } = await afterFailure(t);
    world.npm = [NUMBER];
    assert.match(await again(), /npm has it already/);
    world.files["release/form.json"] = formWith("closed");
    world.calls.length = 0;
    assert.match(await again(), /npm was asked nothing/);
    assert.ok(!world.calls.includes("ask npm"));
    assert.deepEqual(world.acts(), []);
  });

  await t.test("another commit stands behind the tag", async (t) => {
    const { world, again } = await afterFailure(t);
    world.tags[0].commit = OTHER_COMMIT;
    await assert.rejects(again(), /stands already/);
    assert.deepEqual(world.acts(), []);
  });

  await t.test("the file beside the release is another one", async (t) => {
    const { world, again } = await afterFailure(t);
    world.beside.set(`100/${PACKAGE}`, Buffer.from("another"));
    await assert.rejects(again(), /does not have the integrity/);
    assert.deepEqual(world.acts(), []);
  });
});

test("a package that npm does not know is left to a person", async (t) => {
  const { world, outside } = standIn();
  world.files["release/form.json"] = formWith("open");
  const folder = folderWithPackage(t);
  for (const code of ["E404", "E500"]) {
    world.npm = code;
    world.calls.length = 0;
    world.tags = [];
    world.releases = [];
    const run = publish(folder, CHECKSUM, outside);
    if (code === "E404")
      assert.match(await run, /does not know .* a person sends the first one/);
    else
      await assert.rejects(
        run,
        /^Error: Asking npm .* failed.*npm said E500\.$/,
      );
    assert.deepEqual(world.acts(), DRAFT_TO_PUBLIC);
  }
  // The second run asks in the same way.
  world.npm = "E404";
  assert.match(
    await publish(folder, CHECKSUM, outside),
    /already, and npm does not know .* a person sends the first one/,
  );
  assert.deepEqual(world.sent, []);
});
