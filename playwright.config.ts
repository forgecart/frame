import { defineConfig } from "@playwright/test";

/** Starts the build of an app on a free port of this computer and keeps the port in `<APP>_PORT`. */
function serverOf(app: string) {
  return {
    command: "pnpm run start --hostname 127.0.0.1 --port 0",
    cwd: `apps/${app}`,
    wait: {
      stdout: new RegExp(`Local: +http://127\\.0\\.0\\.1:(?<${app}_port>\\d+)`),
    },
  };
}

/** The tests of an app, on the build that was started for it. */
function testsOf(app: string) {
  const port = process.env[`${app.toUpperCase()}_PORT`];
  return {
    name: app,
    testDir: `apps/${app}/browser`,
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
  webServer: [serverOf("dashboard"), serverOf("storefront")],
  projects: [testsOf("dashboard"), testsOf("storefront")],
});
