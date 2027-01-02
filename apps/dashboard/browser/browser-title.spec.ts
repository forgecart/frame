import type { Page } from "@playwright/test";

import { expect, test } from "./dashboard-test.ts";

const FIRST = "/dashboard/samples/first";

/**
 * The title that stays after a load. Next.js may write one of its own a moment after the page has
 * written its name, so this waits until the title was the same in 20 drawings one after the other.
 */
async function titleAfterLoad(page: Page) {
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  return page.evaluate(async () => {
    let title = "";
    let same = 0;
    while (same < 20) {
      await new Promise((done) => requestAnimationFrame(done));
      same = document.title === title ? same + 1 : 1;
      title = document.title;
    }
    return title;
  });
}

test("DFRM-0083 the tab of the browser says the open page and ForgeCart, and follows Back", async ({
  page,
}) => {
  await page.goto("/dashboard");
  expect(await titleAfterLoad(page)).toBe("Home · ForgeCart");
  await expect(page.locator("title")).toHaveCount(1);

  await page.goto(FIRST);
  expect(await titleAfterLoad(page)).toBe("First page · ForgeCart");

  await page.getByRole("link", { name: "Third page" }).click();
  await expect(page).toHaveTitle("Third page · ForgeCart");
  await page.reload();
  expect(await titleAfterLoad(page)).toBe("Third page · ForgeCart");

  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(page).toHaveTitle("First page · ForgeCart");
  await expect(page.locator("title")).toHaveCount(1);
});

test("the tab has the name of the product before the code of the page has come", async ({
  request,
}) => {
  const html = await (await request.get("/dashboard")).text();
  const titles = [...html.matchAll(/<title[^>]*>([^<]*)<\/title>/g)];
  expect(titles.map(([, text]) => text)).toEqual(["ForgeCart"]);
});
