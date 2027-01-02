// What the program that makes a release public asks and does outside this computer: at GitHub, with git and with npm.
// An error says what was asked and how it failed. It never holds the word for GitHub or the text of an answer.

import { execFileSync } from "node:child_process";

import type { Outside, Release } from "./publish.ts";

const GITHUB = "https://api.github.com/repos/forgecart/frame";
const PACKAGE = "@forgecart/frame";

/** A release as GitHub gives it, with the fields that are read. */
type Answer = {
  id: number;
  tag_name: string;
  draft: boolean;
  body: string | null;
  assets: { name: string; url: string }[];
  upload_url: string;
};

const releaseOf = (answer: Answer): Release => ({
  id: answer.id,
  tag: answer.tag_name,
  draft: answer.draft,
  text: answer.body ?? "",
  files: answer.assets.map(({ name, url }) => ({ name, url })),
  upload: answer.upload_url,
});

const releaseIn = async (answer: Response): Promise<Release> =>
  releaseOf((await answer.json()) as Answer);

/** Asks GitHub and gives what `read` makes of the answer. */
async function ask<T>(
  method: string,
  address: string,
  read: (answer: Response) => Promise<T>,
  { headers, body }: { headers?: Record<string, string>; body?: BodyInit } = {},
): Promise<T> {
  const word = process.env.GITHUB_TOKEN;
  if (!word) throw new Error("GITHUB_TOKEN has to hold the word for GitHub.");
  const what = `${method} ${new URL(address).pathname}`;
  let answer: Response;
  // Node's own errors are not passed on: the one about a wrong header holds the word.
  try {
    answer = await fetch(address, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${word}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...headers,
      },
      body,
    });
  } catch {
    throw new Error(`GitHub gave no answer to ${what}.`);
  }
  if (!answer.ok)
    throw new Error(`GitHub answered ${what} with ${answer.status}.`);
  try {
    return await read(answer);
  } catch {
    throw new Error(`The answer of GitHub to ${what} cannot be read.`);
  }
}

/** The code in what `npm --json` wrote before it failed. */
function codeOf(written: unknown): string | undefined {
  try {
    const code: unknown = JSON.parse(String(written)).error.code;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
  }
}

/** The real outside. `address` is the one of the repository at GitHub. */
export function outsideAt(address = GITHUB): Outside {
  const json = { "Content-Type": "application/json" };

  async function wholeList<T>(path: string): Promise<T[]> {
    const all: T[] = [];
    for (let page = 1; ; page++) {
      const isLast = await ask(
        "GET",
        `${address}/${path}?per_page=100&page=${page}`,
        async (answer) => {
          all.push(...((await answer.json()) as T[]));
          return !answer.headers.get("link")?.includes('rel="next"');
        },
      );
      if (isLast) return all;
    }
  }

  return {
    newestCommit: () =>
      ask("GET", `${address}/git/ref/heads/main`, async (answer) => {
        const { object } = (await answer.json()) as { object: { sha: string } };
        return object.sha;
      }),
    tags: async () =>
      (await wholeList<{ name: string; commit: { sha: string } }>("tags")).map(
        ({ name, commit }) => ({ name, commit: commit.sha }),
      ),
    releases: async () => (await wholeList<Answer>("releases")).map(releaseOf),
    versions: async () => {
      let written: string;
      try {
        written = execFileSync("npm", ["view", PACKAGE, "versions", "--json"], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "inherit"],
        });
      } catch (error) {
        const { stdout, code: own } = error as {
          stdout?: unknown;
          code?: string;
        };
        const code = codeOf(stdout) ?? own;
        throw Object.assign(
          new Error(
            code === undefined
              ? "npm ended without a code."
              : `npm answered with the code ${code}.`,
          ),
          { code },
        );
      }
      try {
        // For a package with one version npm writes a text and no list.
        const versions: unknown[] = [JSON.parse(written)].flat();
        if (versions.every((version) => typeof version === "string"))
          return versions;
      } catch {
        // It is refused below, like an answer of another form.
      }
      throw new Error("npm gave no list of versions.");
    },
    fileOf: async (commit, path) =>
      execFileSync("git", ["show", `${commit}:${path}`], {
        cwd: import.meta.dirname,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    fileBeside: (url) =>
      ask(
        "GET",
        url,
        async (answer) => Buffer.from(await answer.arrayBuffer()),
        { headers: { Accept: "application/octet-stream" } },
      ),

    removeDraft: ({ id }) =>
      ask("DELETE", `${address}/releases/${id}`, async () => {}),
    makeDraft: (tag, commit, text) =>
      ask("POST", `${address}/releases`, releaseIn, {
        headers: json,
        body: JSON.stringify({
          tag_name: tag,
          target_commitish: commit,
          body: text,
          draft: true,
        }),
      }),
    layBeside: ({ upload }, name, bytes) =>
      ask(
        "POST",
        // GitHub writes what may follow behind the address in braces.
        `${upload.replace(/\{.*$/, "")}?name=${encodeURIComponent(name)}`,
        async (answer) =>
          ((await answer.json()) as { digest?: string }).digest ?? undefined,
        {
          headers: { "Content-Type": "application/octet-stream" },
          body: new Uint8Array(bytes),
        },
      ),
    makePublic: async ({ id }) => {
      await ask("PATCH", `${address}/releases/${id}`, releaseIn, {
        headers: json,
        body: JSON.stringify({ draft: false }),
      });
    },
    sendToNpm: async (path) => {
      execFileSync(
        "npm",
        ["publish", path, "--tag", "early", "--access", "public"],
        // What npm writes goes to standard error: standard output has only the sentence at the end.
        { stdio: ["ignore", 2, 2] },
      );
    },
  };
}
