// Runs the browser tests in the Chromium of one container image, so that a page looks the same on every computer.
//
//   node tools/browser.mjs [arguments of `playwright test`]
//
// Inside the image, as in the run on GitHub, the tests start at once. On a computer Docker starts the image,
// and the browser alone runs in it: the tests and the apps stay outside, and what the tests open is on this computer.

import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

/** The image of the version of `@playwright/test` in package.json. The workflow in .github names it too. */
export const IMAGE =
  "mcr.microsoft.com/playwright:v1.66.1@sha256:07fc423d482c7c7f6d901f2f0ed3b1c8d091210f10d413a4ea03d8d3a24ec8d7";

const playwright = createRequire(
  createRequire(import.meta.url).resolve("@playwright/test/package.json"),
).resolve("playwright/package.json");

/** Runs the tests and gives the status they end with. `browser` is the address of the one in the container. */
function runTests(browser) {
  const run = spawn(
    process.execPath,
    [join(dirname(playwright), "cli.js"), "test", ...process.argv.slice(2)],
    {
      cwd: join(import.meta.dirname, ".."),
      env: { ...process.env, FRAME_BROWSER: browser },
      stdio: "inherit",
    },
  );
  return new Promise((done) => {
    run.once("exit", (status) => done(status ?? 1));
  });
}

function giveUp(why) {
  console.error(why);
  process.exit(1);
}

/**
 * The address of the browser in the image, which is started for it. Inside the image there is none: the browser is at hand.
 * The container goes when this program ends, however it ends.
 */
export async function browserAddress() {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH === "/ms-playwright") return;
  const name = `frame-browser-${randomUUID()}`;
  process.once("exit", () => {
    spawnSync("docker", ["rm", "--force", name], { stdio: "ignore" });
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => process.exit(1));
  }
  // The program that opens the browser is the one the tests use, so the two always have one version.
  const core = realpathSync(
    dirname(createRequire(playwright).resolve("playwright-core/package.json")),
  );
  const server = spawn(
    "docker",
    [
      "run",
      "--rm",
      "--init",
      `--name=${name}`,
      "--user=pwuser",
      "--publish=127.0.0.1::3000",
      `--volume=${core}:/playwright-core:ro`,
      IMAGE,
      "node",
      "/playwright-core/cli.js",
      "run-server",
      "--host=0.0.0.0",
      "--port=3000",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  server.once("error", () =>
    giveUp("The browser tests need Docker, and it cannot be started."),
  );
  server.once("exit", () => giveUp("The container with the browser ended."));
  await new Promise((done) => {
    createInterface(server.stdout).on("line", (line) => {
      if (line.startsWith("Listening on")) done();
    });
  });
  const port = spawnSync("docker", ["port", name, "3000"], {
    encoding: "utf8",
  });
  return `ws://${port.stdout.trim()}/`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(await runTests(await browserAddress()));
}
