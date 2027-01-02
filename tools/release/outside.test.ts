import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { readForm } from "./form.ts";
import { outsideAt } from "./outside.ts";

const WORD = "a-word-that-nobody-may-read";

/** Sets a variable of the environment until the test ends. */
function setInEnvironment(t: TestContext, name: string, value: string) {
  const before = process.env[name];
  process.env[name] = value;
  t.after(() => {
    if (before === undefined) delete process.env[name];
    else process.env[name] = before;
  });
}

type Asked = {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
};

/** A server on this computer that writes down what it is asked. */
async function serverOf(
  t: TestContext,
  answer: (asked: Asked) => {
    status?: number;
    headers?: Record<string, string>;
    body?: unknown;
  },
) {
  const asked: Asked[] = [];
  const server = createServer(async (request, response) => {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part);
    const { method = "", url = "", headers } = request;
    const one = { method, url, headers, body: Buffer.concat(parts).toString() };
    asked.push(one);
    const { status = 200, headers: more, body } = answer(one);
    response.writeHead(status, more);
    response.end(
      body === undefined || typeof body === "string"
        ? body
        : JSON.stringify(body),
    );
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const { port } = server.address() as AddressInfo;
  return { asked, address: `http://127.0.0.1:${port}` };
}

const draft = {
  id: 7,
  tag: "v1",
  draft: true,
  text: "",
  files: [],
  upload: "",
};

test("an answer that failed is told by its status, without the word for GitHub", async (t) => {
  setInEnvironment(t, "GITHUB_TOKEN", WORD);
  const said = "what the answer says";
  const { asked, address } = await serverOf(t, ({ headers }) => ({
    status: 403,
    body: { message: `${said} ${headers.authorization}` },
  }));
  const outside = outsideAt(`${address}/repos/one/two`);
  const upload = `${address}/uploads/7/assets{?name,label}`;
  const rows: [path: string, run: () => Promise<unknown>][] = [
    ["GET /repos/one/two/git/ref/heads/main", () => outside.newestCommit()],
    ["GET /repos/one/two/tags", () => outside.tags()],
    ["GET /repos/one/two/releases", () => outside.releases()],
    ["GET /files/9", () => outside.fileBeside(`${address}/files/9`)],
    ["DELETE /repos/one/two/releases/7", () => outside.removeDraft(draft)],
    ["POST /repos/one/two/releases", () => outside.makeDraft("v1", "a", "")],
    [
      "POST /uploads/7/assets",
      () => outside.layBeside({ ...draft, upload }, "one", Buffer.from("1")),
    ],
    ["PATCH /repos/one/two/releases/7", () => outside.makePublic(draft)],
  ];
  const withoutSecrets = (error: Error) => {
    const all = `${error.stack} ${JSON.stringify(error)} ${String(error.cause)}`;
    assert.ok(!all.includes(WORD));
    assert.ok(!all.includes(said));
  };
  for (const [path, run] of rows)
    await assert.rejects(run(), (error: Error) => {
      assert.equal(error.message, `GitHub answered ${path} with 403.`);
      withoutSecrets(error);
      return true;
    });
  assert.equal(asked.length, rows.length);
  for (const { headers } of asked)
    assert.equal(headers.authorization, `Bearer ${WORD}`);

  // An answer that is no JSON, a server that is gone, and a word that Node does not take into a header.
  const odd = await serverOf(t, () => ({ body: said }));
  await assert.rejects(outsideAt(odd.address).tags(), (error: Error) => {
    assert.match(error.message, /GET \/tags cannot be read/);
    withoutSecrets(error);
    return true;
  });
  process.env.GITHUB_TOKEN = `${WORD}\n${WORD}`;
  await assert.rejects(outside.tags(), (error: Error) => {
    assert.match(error.message, /no answer to GET \/repos\/one\/two\/tags/);
    withoutSecrets(error);
    return true;
  });
  process.env.GITHUB_TOKEN = "";
  await assert.rejects(outside.tags(), /GITHUB_TOKEN has to hold/);
});

test("a list is read to its last page, and a file goes to the address that GitHub names for it", async (t) => {
  setInEnvironment(t, "GITHUB_TOKEN", WORD);
  const uploads = await serverOf(t, () => ({
    status: 201,
    body: { digest: "sha256:12" },
  }));
  const releaseOn = (id: number, isDraft: boolean) => ({
    id,
    tag_name: `v${id}`,
    draft: isDraft,
    body: null,
    assets: [{ name: "one", url: `${uploads.address}/assets/${id}` }],
    upload_url: `${uploads.address}/releases/${id}/assets{?name,label}`,
  });
  const { asked, address } = await serverOf(t, ({ method, url }) => {
    if (method === "POST") return { status: 201, body: releaseOn(300, true) };
    if (method === "DELETE") return { status: 204 };
    if (method === "PATCH") return { body: releaseOn(300, false) };
    if (url === "/git/ref/heads/main")
      return { body: { object: { sha: "abc" } } };
    const { pathname, searchParams } = new URL(url, "http://one");
    assert.equal(searchParams.get("per_page"), "100");
    const page = Number(searchParams.get("page"));
    const next = `<http://one${pathname}?page=${page + 1}>; rel="next"`;
    const last = '<http://one/?page=2>; rel="last"';
    return {
      headers: { link: page === 1 ? `${next}, ${last}` : last },
      body:
        pathname === "/tags"
          ? [{ name: `v${page}`, commit: { sha: `${page}` } }]
          : page === 1
            ? Array.from({ length: 100 }, (_, at) => releaseOn(at, false))
            : [releaseOn(200, true)],
    };
  });
  const outside = outsideAt(address);

  assert.equal(await outside.newestCommit(), "abc");
  assert.deepEqual(await outside.tags(), [
    { name: "v1", commit: "1" },
    { name: "v2", commit: "2" },
  ]);
  const releases = await outside.releases();
  assert.equal(releases.length, 101);
  const found = releases.find(({ draft }) => draft);
  assert.deepEqual(found, {
    id: 200,
    tag: "v200",
    draft: true,
    text: "",
    files: [{ name: "one", url: `${uploads.address}/assets/200` }],
    upload: `${uploads.address}/releases/200/assets{?name,label}`,
  });

  asked.length = 0;
  const digest = await outside.layBeside(
    found,
    "files.json.sig",
    Buffer.from("bytes"),
  );
  assert.equal(digest, "sha256:12");
  assert.deepEqual(asked, []);
  const [{ method, url, headers, body }] = uploads.asked;
  assert.deepEqual(
    [method, url, headers["content-type"], headers["content-length"], body],
    [
      "POST",
      "/releases/200/assets?name=files.json.sig",
      "application/octet-stream",
      "5",
      "bytes",
    ],
  );

  // What is asked for a file, a draft, its removal and the public release.
  await outside.fileBeside(found.files[0].url);
  assert.equal(uploads.asked[1].url, "/assets/200");
  assert.equal(uploads.asked[1].headers.accept, "application/octet-stream");
  const made = await outside.makeDraft("v300", "abc", "the text");
  assert.equal(made.id, 300);
  await outside.makePublic(made);
  await outside.removeDraft(made);
  assert.deepEqual(
    asked.map(({ method, url, body }) => [
      method,
      url,
      body === "" ? undefined : JSON.parse(body),
    ]),
    [
      [
        "POST",
        "/releases",
        {
          tag_name: "v300",
          target_commitish: "abc",
          body: "the text",
          draft: true,
        },
      ],
      ["PATCH", "/releases/300", { draft: false }],
      ["DELETE", "/releases/300", undefined],
    ],
  );
});

test("npm is asked for a list and told by the code of its error, and a file goes there under the name early", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "frame-npm-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const words = join(folder, "words.json");
  /** Puts a program in the place of npm. It keeps the words of its call, writes `text` and ends with `status`. */
  const npmThat = (text: string, status: number) =>
    writeFileSync(
      join(folder, "npm"),
      `#!${process.execPath}
require("node:fs").writeFileSync(${JSON.stringify(words)}, JSON.stringify(process.argv.slice(2)));
process.stdout.write(${JSON.stringify(text)});
process.exitCode = ${status};
`,
      { mode: 0o755 },
    );
  const wordsOfCall = () => JSON.parse(readFileSync(words, "utf8"));
  setInEnvironment(
    t,
    "PATH",
    [folder, dirname(process.execPath), process.env.PATH].join(delimiter),
  );
  const outside = outsideAt("http://127.0.0.1:1");

  npmThat('["1.1.0", "1.2.0"]', 0);
  assert.deepEqual(await outside.versions(), ["1.1.0", "1.2.0"]);
  assert.deepEqual(wordsOfCall(), [
    "view",
    "@forgecart/frame",
    "versions",
    "--json",
  ]);
  // For one version npm writes no list.
  npmThat('"1.1.0"', 0);
  assert.deepEqual(await outside.versions(), ["1.1.0"]);
  for (const text of ["", "{}", "[1]"]) {
    npmThat(text, 0);
    await assert.rejects(outside.versions(), /no list of versions/);
  }
  for (const code of ["E404", "E500"]) {
    npmThat(JSON.stringify({ error: { code, summary: "why" } }), 1);
    await assert.rejects(outside.versions(), {
      code,
      message: `npm answered with the code ${code}.`,
    });
  }
  npmThat("broken", 1);
  await assert.rejects(outside.versions(), {
    code: undefined,
    message: "npm ended without a code.",
  });

  npmThat("", 0);
  await outside.sendToNpm("/one/frame.tgz");
  assert.deepEqual(wordsOfCall(), [
    "publish",
    "/one/frame.tgz",
    "--tag",
    "early",
    "--access",
    "public",
  ]);
  npmThat("", 1);
  await assert.rejects(outside.sendToNpm("/one/frame.tgz"), /npm publish/);
});

test("a file of a commit is read from git, and one that the commit lacks is an error", async () => {
  const commit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: import.meta.dirname,
    encoding: "utf8",
  }).trim();
  const outside = outsideAt("http://127.0.0.1:1");
  const form = await outside.fileOf(commit, "release/form.json");
  assert.equal(readForm(form.toString()).major, 1);
  await assert.rejects(outside.fileOf(commit, "release/none.json"));
});
