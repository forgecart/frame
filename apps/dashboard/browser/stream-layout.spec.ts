import type { Page } from "@playwright/test";

import { expect, test } from "./dashboard-test.ts";

const press = (page: Page, label: string) =>
  page.getByRole("button", { name: label }).click();

test("a layout named in the address is kept, and the address is clean", async ({
  page,
}) => {
  const html = page.locator("html");
  await page.goto("/dashboard?layout=classic");
  await expect(html).toHaveAttribute("data-layout", "classic");
  await expect(page).toHaveURL("/dashboard");
  // Without what Next keeps in the entry a step back to it would do nothing.
  expect(await page.evaluate(() => history.state)).toMatchObject({
    __NA: true,
  });

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(html).toHaveAttribute("data-layout", "classic");
  await expect(page).toHaveURL("/dashboard");
});

test("a layout named in the address does not come back when the page is read again", async ({
  page,
}) => {
  const address = "/parts/stream-layout/tried?page=2";
  await page.goto(`${address}&layout=classic`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html")).toHaveAttribute("data-layout", "classic");
  await expect(page).toHaveURL(address);

  // Next writes its own copy of the address when it reads the page again: only after that is there something to see.
  const written = page.evaluate(
    () =>
      new Promise<void>((done) => {
        navigation.addEventListener("currententrychange", () => done(), {
          once: true,
        });
      }),
  );
  const answered = page.waitForResponse(
    (answer) => answer.request().headers().rsc === "1",
  );
  await press(page, "Read again");
  await (await answered).finished();
  await written;
  await expect(page).toHaveURL(address);
});

test("a switch begins from the layout that is kept, and not from the one of the first drawing", async ({
  page,
}) => {
  const html = page.locator("html");
  const open = async (address: string) => {
    await page.goto(address);
    await page.waitForLoadState("networkidle");
  };

  await open("/parts/stream-layout/tried");
  await press(page, "Classic");
  await expect(html).toHaveAttribute("data-layout", "classic");

  for (const address of [
    "/parts/stream-layout/tried",
    "/parts/stream-layout/tried?layout=classic",
  ]) {
    await open(address);
    await expect(html).toHaveAttribute("data-layout", "classic");
    await press(page, "Stream");
    await expect(html).toHaveAttribute("data-layout", "stream");
  }
});
