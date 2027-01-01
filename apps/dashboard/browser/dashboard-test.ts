import { join } from "node:path";

import { test as base, type BrowserContext } from "@playwright/test";

export { expect } from "@playwright/test";

/** What every address outside of this computer answers. */
const PICTURE = join(import.meta.dirname, "../public/apple-touch-icon.png");

/** The logo of the menu beats without end, and a browser without a graphics card then draws so slowly that tests run out of time. */
const LOGO_AT_REST = ".logo-animated * { animation: none !important; }";

/**
 * Makes a browser context ready to open `/dashboard`: no page in it asks an address outside of this
 * computer, as the picture of the person does, and the logo stands still. `test` has done it for its own
 * context; this is for one that a test opens by itself.
 */
export async function readyForDashboard(
  context: BrowserContext,
): Promise<void> {
  await context.route(
    ({ hostname }) => hostname !== "127.0.0.1",
    (route) => route.fulfill({ path: PICTURE }),
  );
  await context.addInitScript((style) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(style);
    document.adoptedStyleSheets.push(sheet);
  }, LOGO_AT_REST);
}

/** The `test` of every file that opens `/dashboard`. */
export const test = base.extend({
  context: async ({ context }, give) => {
    await readyForDashboard(context);
    await give(context);
  },
});
