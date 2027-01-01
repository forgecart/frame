import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { Page } from "@playwright/test";

import { expect, readyForDashboard, test } from "./dashboard-test.ts";

const KEY = "__FORGECART_APPEARANCE_v1__";

/** The ground of the two themes, as the browser says its colour. */
const LIGHT = "rgb(233, 235, 239)";
const DARK = "rgb(8, 9, 12)";

/** What a browser keeps after a choice. */
function chosen(theme: string, layout = "stream") {
  return JSON.stringify({
    theme,
    radius: "default",
    border: "thin",
    glass: "frosted",
    layout,
  });
}

/** Opens the pages of `page` in a browser that made this choice before. */
async function chose(page: Page, theme: string, layout?: string) {
  await page.addInitScript(([key, text]) => localStorage.setItem(key, text), [
    KEY,
    chosen(theme, layout),
  ] as const);
}

/** What stands on `<html>`. */
function marks(page: Page) {
  return page.evaluate(() => ({ ...document.documentElement.dataset }));
}

function ground(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

/** A server that sends the page of the dashboard as far as its first heading, and never the rest. */
async function slowly(address: string) {
  const html = await (await fetch(new URL("/dashboard", address))).text();
  const first = html
    .slice(0, html.indexOf("</h1>") + "</h1>".length)
    .replaceAll('"/_next/', `"${address}/_next/`);
  const server = createServer((_, answer) => {
    answer.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    answer.write(first);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  return {
    address: `http://127.0.0.1:${port}/`,
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}

test("DFND-0001 the first thing painted has the look that was chosen, or the machine's without a choice, before the rest of the page is there", async ({
  browser,
  baseURL,
}) => {
  for (const { theme, machine, mode, painted } of [
    {
      theme: "forgecart-dark",
      machine: "light",
      mode: "dark",
      painted: DARK,
    },
    { theme: undefined, machine: "dark", mode: "dark", painted: DARK },
    { theme: undefined, machine: "light", mode: "light", painted: LIGHT },
  ] as const) {
    const server = await slowly(baseURL ?? "");
    const page = await browser.newPage({ colorScheme: machine });
    try {
      await readyForDashboard(page.context());
      if (theme !== undefined) await chose(page, theme);
      await page.goto(server.address, { waitUntil: "commit" });
      await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => performance.getEntriesByType("paint").length),
        )
        .toBeGreaterThan(0);
      expect(await page.evaluate(() => document.readyState)).toBe("loading");
      expect(await marks(page)).toEqual({
        ...(theme !== undefined && { theme }),
        mode,
        layout: "stream",
      });
      expect(await ground(page)).toBe(painted);
    } finally {
      await page.close();
      server.close();
    }
  }
});

test("the page that the server sends names no theme", async ({ request }) => {
  const html = await (await request.get("/dashboard")).text();
  expect(html.match(/<html[^>]*>/)?.[0]).toBe(
    '<html lang="en" class="group group/html">',
  );
});

test("DFND-0002 each of the three choices writes its theme or none, light or dark, and the layout", async ({
  context,
}) => {
  for (const [theme, layout, expected] of [
    ["forgecart", "stream", { theme: "forgecart", mode: "light" }],
    ["forgecart-dark", "classic", { theme: "forgecart-dark", mode: "dark" }],
    ["system", "stream", { mode: "light" }],
  ] as const) {
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: "light" });
    await chose(page, theme, layout);
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    expect(await marks(page)).toEqual({ ...expected, layout });
  }
});

test("DFND-0003 under System the open page turns dark when the machine does", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  expect(await ground(page)).toBe(LIGHT);

  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => marks(page)).toMatchObject({ mode: "dark" });
  expect(await ground(page)).toBe(DARK);
});

test("DFND-0004 a theme chosen in one tab is taken over by the other, a layout is not", async ({
  context,
}) => {
  const here = await context.newPage();
  const there = await context.newPage();
  for (const page of [here, there]) {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
  }

  await there.evaluate(([key, text]) => localStorage.setItem(key, text), [
    KEY,
    chosen("forgecart-dark", "classic"),
  ] as const);
  await expect
    .poll(() => marks(here))
    .toEqual({ theme: "forgecart-dark", mode: "dark", layout: "stream" });
  expect(await here.evaluate((key) => localStorage.getItem(key), KEY)).toBe(
    chosen("forgecart-dark", "classic"),
  );
});

test("DFND-0006 the typeface and the icons come from the server of the page, and no other host is asked", async ({
  page,
  baseURL,
}) => {
  const asked: URL[] = [];
  page.on("request", (request) => asked.push(new URL(request.url())));
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");

  expect(
    await page.evaluate(() =>
      [...document.fonts]
        .filter(({ status }) => status === "loaded")
        .map(({ family }) => family),
    ),
  ).toContain("Inter Variable");
  expect(asked.some(({ pathname }) => pathname.endsWith(".woff2"))).toBe(true);
  // An icon is a picture inside the sheet.
  expect(
    await page.evaluate(() => {
      const icon = document.createElement("span");
      icon.className = "lucide--house";
      document.body.append(icon);
      return getComputedStyle(icon).getPropertyValue("--svg");
    }),
  ).toMatch(/^url\(["']?data:image\/svg\+xml/);
  // Gravatar alone is asked besides, for the picture of the person.
  for (const { protocol, origin } of asked) {
    if (protocol !== "data:")
      expect([baseURL, "https://www.gravatar.com"]).toContain(origin);
  }
});

test("DFND-0190 the pointer is a hand over what can be pressed or opened, and a part's own pointer counts", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  await page.locator("body").evaluate((body) => {
    body.innerHTML = `
      <style>@layer utilities { .cursor-grab { cursor: grab } }</style>
      <button id="pressed">On</button>
      <button id="off" disabled>Off</button>
      <div id="role" role="button">On</div>
      <div id="role-off" role="button" aria-disabled="true">Off</div>
      <select id="opened"><option>On</option></select>
      <select id="closed" disabled><option>Off</option></select>
      <button id="own" class="cursor-grab">Own</button>`;
  });
  const pointer = (id: string) =>
    page
      .locator(`#${id}`)
      .evaluate((element) => getComputedStyle(element).cursor);
  for (const id of ["pressed", "role", "opened"]) {
    expect(await pointer(id), id).toBe("pointer");
  }
  for (const id of ["off", "role-off", "closed"]) {
    expect(await pointer(id), id).not.toBe("pointer");
  }
  expect(await pointer("own")).toBe("grab");
});
