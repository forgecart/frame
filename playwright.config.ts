import { defineConfig } from "@playwright/test";

/** Starts the build of an app on a free port of this computer, with `words` in its environment, and keeps the port in `<APP>_PORT`. */
function serverOf(app: string, words: Record<string, string> = {}) {
  return {
    command: "pnpm run start --hostname 127.0.0.1 --port 0",
    cwd: `apps/${app}`,
    env: words,
    wait: {
      stdout: new RegExp(`Local: +http://127\\.0\\.0\\.1:(?<${app}_port>\\d+)`),
    },
  };
}

/** The tests of an app or a package, on the build of an app that was started for them. */
function testsOf(folder: string, app: string) {
  const port = process.env[`${app.toUpperCase()}_PORT`];
  return {
    name: folder,
    testDir: `${folder}/browser`,
    use: { baseURL: `http://127.0.0.1:${port}` },
  };
}

// The address of the browser in the container, from tools/browser.mjs; inside the image there is none.
const browser = process.env.FRAME_BROWSER;

export default defineConfig({
  forbidOnly: process.env.CI !== undefined,
  fullyParallel: true,
  reporter: "list",
  use: {
    browserName: "chromium",
    ...(browser !== undefined && {
      connectOptions: { wsEndpoint: browser, exposeNetwork: "<loopback>" },
    }),
  },
  webServer: [
    // With made-up people, since there is no engine to ask yet, and with the sheet of the parts, on which packages/ui is tested.
    serverOf("dashboard", { FRAME_SAMPLE_DATA: "1", FRAME_PARTS_SHEET: "1" }),
    serverOf("storefront"),
  ],
  projects: [
    testsOf("apps/dashboard", "dashboard"),
    testsOf("apps/storefront", "storefront"),
    testsOf("packages/ui", "dashboard"),
  ],
});
