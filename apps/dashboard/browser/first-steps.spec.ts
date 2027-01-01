import { expect, test } from "@playwright/test";

import { startApp } from "../../../tools/start-app.ts";

test("a page is told which steps are done, and a question that failed is put right by the next asking", async ({
  page,
}) => {
  const line = page.getByTestId("first-steps");
  const press = (label: string) =>
    page.getByRole("button", { name: label }).click();
  const guided = await startApp("dashboard", {
    FRAME_SAMPLE_DATA: "1",
    FRAME_PARTS_SHEET: "1",
    FRAME_HOME_GUIDE: "1",
  });
  try {
    // A cookie counts for every port of its host, so the usual server of the tests gets it too.
    await page.context().addCookies([
      {
        name: "frame-sample",
        value: "first-steps-no-answer",
        url: guided.address,
      },
    ]);
    await page.goto(`${guided.address}/parts/first-steps/tried`);
    await expect(line).toHaveText("waiting");
    await press("Check");
    // The browser keeps the name of the shop once the check has read it.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("fc-store-name")))
      .toBe("shop-1 Blue Cups");
    await press("Ask");
    await expect(line).toHaveText("storefront");
    await press("Ask");
    await expect(line).toHaveText("storefront, domain");
  } finally {
    guided.stop();
  }

  // The usual server of the tests was not told to show the guide.
  await page.goto("/parts/first-steps/tried");
  await expect(line).toHaveText("off");
});
