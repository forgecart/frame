import type { Page } from "@playwright/test";

import { expect, test } from "./dashboard-test.ts";

/** The browser of `page` asks for the sample data in this state from here on. */
async function become(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
}

/** Opens `address`, and gives its status and each address that the page had on the way, the last one with it. */
async function open(page: Page, address: string) {
  const visited: string[] = [];
  page.on("request", (request) => {
    if (!request.isNavigationRequest()) return;
    const { pathname, search } = new URL(request.url());
    visited.push(pathname + search);
  });
  const answer = await page.goto(address);
  await page.waitForLoadState("networkidle");
  return { visited, status: answer?.status() };
}

const keptName = (page: Page) =>
  page.evaluate(() => localStorage.getItem("fc-store-name"));

test("DFND-0106 the page opens when the engine cannot be reached while the person and the shops are read", async ({
  page,
  baseURL,
}) => {
  await become(page, "no-answer", baseURL);
  expect(await open(page, "/dashboard")).toEqual({
    visited: ["/dashboard"],
    status: 200,
  });
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  expect(await keptName(page)).toBeNull();
});

test("DFND-0113 a person who is signed in gets the page they asked for, and no other page comes before it", async ({
  page,
  baseURL,
}) => {
  await become(page, "signed-in", baseURL);
  expect(await open(page, "/dashboard?page=2")).toEqual({
    visited: ["/dashboard?page=2"],
    status: 200,
  });
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
});

test("DFND-0127 after a reload the name of the shop is there before the engine has answered, and after signing out it is gone from this browser", async ({
  page,
  baseURL,
}) => {
  const faults: string[] = [];
  page.on("pageerror", (fault) => faults.push(fault.message));
  const name = page.getByTestId("open-shop-name");
  const press = (label: string) =>
    page.getByRole("button", { name: label }).click();

  await become(page, "signed-in", baseURL);
  await page.goto("/parts/open-shop/tried");
  await expect(name).toHaveText("");
  await press("Check");
  await expect(name).toHaveText("Blue Cups");
  expect(await keptName(page)).toBe("shop-1 Blue Cups");

  // From here on no answer comes, so the name can be from this browser alone.
  await become(page, "no-answer", baseURL);
  await page.reload();
  await expect(name).toHaveText("Blue Cups");
  await press("Check");
  await expect(name).toHaveText("Blue Cups");

  await press("Sign out");
  await page.waitForURL("/_forgecart/sign-out");
  expect(await keptName(page)).toBeNull();
  await page.goto("/parts/open-shop/tried");
  await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
  await expect(name).toHaveText("");
  // The first drawing in the browser was each time the one of the server.
  expect(faults).toEqual([]);
});
