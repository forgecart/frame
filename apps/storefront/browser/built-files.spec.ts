import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import { expect, test, type APIRequestContext } from "@playwright/test";

import { startApp } from "../../../tools/start-app.ts";

/** Made up, and not in the form of a real key. */
const KEY = "made-up-key-".repeat(4).slice(0, 40);

/** What no visitor may get, and what a failure calls it: the key itself is never written there. */
const LOOKED_FOR = [
  { what: "the key", text: KEY },
  { what: "FORGECART_CREDENTIAL", text: "FORGECART_CREDENTIAL" },
  { what: "engine-of-the-test", text: "engine-of-the-test" },
];

/** Which of them stand in `text`, by what a failure calls them. */
function foundIn(text: string): string[] {
  return LOOKED_FOR.filter((word) => text.includes(word.text)).map(
    ({ what }) => what,
  );
}

const LIVE = {
  FORGECART_PLACE: "live",
  FORGECART_ENGINE_URL: "https://engine-of-the-test.example",
  FORGECART_CREDENTIAL: KEY,
  FORGECART_PUBLIC_ORIGIN: "https://shop.example",
  FORGECART_DASHBOARD_URL: "https://sign-in.example",
};

/** The two ways in which a browser asks for an address. Without `?_rsc` the second is answered by an empty redirect. */
const WAYS = {
  page: { behind: "", headers: { Accept: "text/html" }, type: "text/html" },
  data: { behind: "?_rsc", headers: { RSC: "1" }, type: "text/x-component" },
} as const;

/** Asks for an address in one way, looks at the status and the type, then through all of the answer, and gives its body. */
async function lookedThrough(
  request: APIRequestContext,
  origin: string,
  path: string,
  way: keyof typeof WAYS,
  status: number,
): Promise<string> {
  const { behind, headers, type } = WAYS[way];
  const answer = await request.get(`${origin}${path}${behind}`, {
    headers,
    maxRedirects: 0,
  });
  const name = `${path} as ${way}`;
  expect(answer.status(), name).toBe(status);
  expect(answer.headers()["content-type"]?.split(";")[0], name).toBe(type);

  const body = await answer.text();
  // Each part by itself, so that a failure in one does not hide what stands in another.
  for (const [part, text] of [
    ["status line", `${answer.status()} ${answer.statusText()}`],
    [
      "headers",
      answer
        .headersArray()
        .map((header) => `${header.name}: ${header.value}`)
        .join("\n"),
    ],
    ["body", body],
  ] as const) {
    expect.soft(foundIn(text), `${name}, ${part}`).toEqual([]);
  }
  return body;
}

const APP = join(import.meta.dirname, "..");

/** Every file below a folder of the app, by its path from there with `/` between the names. */
async function filesBelow(folder: string): Promise<string[]> {
  const top = join(APP, folder);
  const entries = await readdir(top, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(top, join(entry.parentPath, entry.name)).split(sep).join("/"),
    );
}

/** Every file that a browser can get: where it stands in the app, by the address at which the storefront gives it out. */
async function filesForTheBrowser(): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const [folder, address] of [
    [".next/static", "/_next/static"],
    ["public", ""],
  ] as const) {
    if (folder === "public" && !existsSync(join(APP, folder))) continue;
    for (const path of await filesBelow(folder))
      files.set(`${address}/${path}`, `${folder}/${path}`);
  }
  return files;
}

/** What is found in some files of the app, each with the name of its file. */
async function foundInFiles(files: Iterable<string>): Promise<string[]> {
  const found: string[] = [];
  for (const file of files) {
    // In latin1 every byte is a letter, so a file of any kind can be read.
    const text = await readFile(join(APP, file), "latin1");
    for (const what of foundIn(text)) found.push(`${file}: ${what}`);
  }
  return found;
}

test("SFPG-0041 the key, the name of its setting and the address of the engine stand in no answer for a page", async ({
  request,
}) => {
  const app = await startApp("storefront", LIVE);
  try {
    // Only whether it is there: a failure of `toContain` would write out the whole body.
    const page = await lookedThrough(request, app.address, "/", "page", 200);
    expect(page.includes("<main"), "/ as page has <main").toBe(true);
    const data = await lookedThrough(request, app.address, "/", "data", 200);
    expect(data.includes('"main"'), '/ as data has "main"').toBe(true);
  } finally {
    app.stop();
  }
});

test("SFPG-0041 none of them stands in the answer for an address that no page has", async ({
  request,
}) => {
  const app = await startApp("storefront", LIVE);
  try {
    for (const way of ["page", "data"] as const) {
      const path = "/nobody/knows";
      const body = await lookedThrough(request, app.address, path, way, 404);
      expect(body.length, `${path} as ${way}`).toBeGreaterThan(0);
    }
  } finally {
    app.stop();
  }
});

test("SFPG-0041 none of them stands in a file that was built for the browser", async () => {
  const files = [...(await filesForTheBrowser()).values()];
  for (const kind of [".js", ".css"]) {
    expect(
      files.some((file) => file.endsWith(kind)),
      `a ${kind} file for the browser`,
    ).toBe(true);
  }
  expect(await foundInFiles(files)).toEqual([]);

  // The server reads the setting, so its files hold the name: the same search finds it there.
  const server = (await filesBelow(".next/server")).map(
    (path) => `.next/server/${path}`,
  );
  expect(
    (await foundInFiles(server)).some((found) =>
      found.endsWith(": FORGECART_CREDENTIAL"),
    ),
    "the search finds FORGECART_CREDENTIAL in the files of the server",
  ).toBe(true);
});

test("all that the page loads was looked through", async ({ request }) => {
  const files = await filesForTheBrowser();
  const app = await startApp("storefront", LIVE);
  try {
    const answer = await request.get(app.address, {
      headers: WAYS.page.headers,
      maxRedirects: 0,
    });
    expect(answer.status()).toBe(200);
    expect(answer.headers()["content-type"]?.split(";")[0]).toBe("text/html");

    const html = await answer.text();
    const addresses = new Set(
      [...html.matchAll(/\s(?:src|href)="(\/_next\/[^"]+)"/g)].map(
        ([, address]) => address.replaceAll("&amp;", "&"),
      ),
    );
    expect(addresses.size).toBeGreaterThan(0);
    for (const address of addresses) {
      const url = new URL(address, app.address);
      const loaded = await request.get(url.href, { maxRedirects: 0 });
      expect(loaded.status(), address).toBe(200);
      expect(files.has(decodeURIComponent(url.pathname)), address).toBe(true);
    }
  } finally {
    app.stop();
  }
});
