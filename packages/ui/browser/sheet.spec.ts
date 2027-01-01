import { join } from "node:path";

import { expect, test } from "@playwright/test";

import {
  comparePictures,
  othersOf,
  readPictures,
  statusOf,
  tableOf,
  takePictures,
  uncutPictures,
} from "../../../tools/picture.ts";
import { startApp } from "../../../tools/start-app.ts";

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

test("DFND-0130 two runs give the same bytes for each picture, and each part looks like its kept picture", async ({
  browser,
  baseURL,
}) => {
  // A change that is meant keeps its new pictures with `pnpm pictures --keep`.
  const kept = readPictures(join(import.meta.dirname, "pictures"));
  // Each part brings pictures of its own, so the time it may take grows with them.
  test.setTimeout(60_000 + 1_000 * kept.size);
  const first = await takePictures(browser, baseURL ?? "");
  // One that is its kept picture to the pixel is the same in two runs already: only the parts of the others are taken again.
  const others = othersOf(kept, first);
  const parts = new Set([...others.keys()].map((name) => name.split("--")[0]));
  if (parts.size > 0) {
    const second = await takePictures(browser, baseURL ?? "", [...parts]);
    const changing = [...others].filter(
      ([name, { window }]) => !second.get(name)?.window.equals(window),
    );
    expect(changing.map(([name]) => name)).toEqual([]);
  }

  // To look for other pixels takes longer than to take a picture: only where one is another.
  const beside = [...kept].filter(
    ([name]) => !first.has(name) || others.has(name),
  );
  const compared = comparePictures(new Map(beside), others);
  expect(
    statusOf(compared),
    tableOf(compared.filter(({ result }) => result !== "same")),
  ).toBe(0);
  expect(
    uncutPictures(kept, first),
    "Each of these shows a whole window for a part alone. `pnpm pictures --keep` cuts them and leaves the others as they are.",
  ).toEqual([]);
});
