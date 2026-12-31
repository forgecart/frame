import { join } from "node:path";

import { expect, test } from "@playwright/test";

import {
  comparePictures,
  readPictures,
  statusOf,
  tableOf,
  takePictures,
  type Pictures,
} from "../../../tools/picture.ts";
import { startApp } from "../../../tools/start-app.ts";

/** Those of `pictures` that `beside` has not, or has with other bytes. */
function othersOf(pictures: Pictures, beside: Pictures): Pictures {
  return new Map(
    [...pictures].filter(
      ([name, picture]) => !beside.get(name)?.equals(picture),
    ),
  );
}

test("DFND-0128 the sheet lists each part with its states on a server that was started for it, and answers 404 on any other", async ({
  page,
  request,
}) => {
  await page.goto("/parts");
  await page.getByRole("link", { name: "avatar two-words" }).click();
  await expect(page).toHaveURL("/parts/avatar/two-words");
  await expect(page.getByText("MS", { exact: true })).toBeVisible();
  for (const address of ["/parts/avatar", "/parts/avatar/none"]) {
    expect((await request.get(address)).status(), address).toBe(404);
  }

  const shop = await startApp("dashboard");
  try {
    for (const path of ["/parts", "/parts/avatar/two-words"]) {
      const answer = await request.get(`${shop.address}${path}`);
      expect(answer.status(), path).toBe(404);
    }
  } finally {
    shop.stop();
  }
});

test("a look in the address draws a state in it and keeps nothing", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/parts/avatar/two-words?look=dark");
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "forgecart-dark",
  );
  await page.goto("/parts/avatar/two-words");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("DFND-0130 two runs in a row give the same bytes for each picture, and each part looks like its kept picture", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const first = await takePictures(browser, baseURL ?? "");
  const second = await takePictures(browser, baseURL ?? "");
  expect([...second.keys()]).toEqual([...first.keys()]);
  expect([...othersOf(first, second).keys()]).toEqual([]);

  // A change that is meant keeps its new pictures with `pnpm pictures --keep`.
  const kept = readPictures(join(import.meta.dirname, "pictures"));
  // To look for other pixels takes longer than to take a picture: only where the bytes are others.
  const compared = comparePictures(
    othersOf(kept, first),
    othersOf(first, kept),
  );
  expect(
    statusOf(compared),
    tableOf(compared.filter(({ result }) => result !== "same")),
  ).toBe(0);
});
