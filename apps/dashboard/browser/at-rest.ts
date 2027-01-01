import type { Page } from "@playwright/test";

/**
 * Waits until the column of the opened pages has come to rest: no page is on its
 * way, and the column has stood in one place for 20 drawings one after the other.
 * Before that a place cannot be compared, and a press after Back may be overtaken.
 */
export async function atRest(page: Page): Promise<void> {
  await page.locator("#layout-content").evaluate(async (column) => {
    let drawings = 0;
    let top = column.scrollTop;
    while (drawings < 20) {
      await new Promise((done) => requestAnimationFrame(done));
      const feed = column.querySelector('[role="feed"]');
      const isCalm = feed?.ariaBusy === "false" && column.scrollTop === top;
      drawings = isCalm ? drawings + 1 : 0;
      top = column.scrollTop;
    }
  });
}
