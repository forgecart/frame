import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

/** What Gravatar is asked for: the SHA-256 of `mira@shop.example` and of `joon@shop.example`. */
const MIRA =
  "https://www.gravatar.com/avatar/c729d28b25cff6ff1b6e91cab0728081b649453e0f273d63c2f3c26dee2e08db?d=404&s=160";
const JOON =
  "https://www.gravatar.com/avatar/8e610a2ce131405fb1933d46d8f6fa0be3969a7ab3f43c7eac46281fe484beca?d=404&s=160";

const PICTURE = readFileSync(
  join(
    import.meta.dirname,
    "../../../apps/dashboard/public/apple-touch-icon.png",
  ),
);

/**
 * Answers in the place of every address outside of this computer, so that no test asks one:
 * those in `known` have a picture, the others none. Gives back what was asked for.
 */
async function standInForOthers(page: Page, known: string[] = []) {
  const asked: string[] = [];
  await page.route(
    (address) => address.hostname !== "127.0.0.1",
    (route) => {
      const address = route.request().url();
      asked.push(address);
      return known.includes(address)
        ? route.fulfill({ contentType: "image/png", body: PICTURE })
        : route.fulfill({ status: 404 });
    },
  );
  return asked;
}

test("DFND-0020 without an e-mail address the avatar draws two letters of a name, or a question mark for none, in the size asked for, and asks no address for a picture", async ({
  page,
  baseURL,
}) => {
  const pictures: string[] = [];
  page.on("request", (request) => {
    const { origin } = new URL(request.url());
    if (request.resourceType() === "image" || origin !== baseURL)
      pictures.push(request.url());
  });

  for (const { state, name, letters, size } of [
    { state: "two-words", name: "Mira Sample", letters: "MS", size: 36 },
    { state: "one-word", name: "Mira", letters: "MI", size: 64 },
    { state: "no-name", name: "", letters: "?", size: 36 },
    { state: "quiet", name: "Mira van Sample", letters: "MS", size: 28 },
  ]) {
    await page.goto(`/parts/avatar/${state}`);
    await page.waitForLoadState("networkidle");
    const avatar = page.getByText(letters, { exact: true });
    await expect(avatar).toHaveAttribute("aria-label", name);
    expect(await avatar.boundingBox(), state).toMatchObject({
      width: size,
      height: size,
    });
  }
  expect(pictures).toEqual([]);
});

test("DFND-0218 a person with an e-mail address gets the picture that Gravatar has for it, asked for once by a code of the address", async ({
  page,
}) => {
  const asked = await standInForOthers(page, [MIRA]);
  await page.goto("/parts/avatar/gravatar");
  const picture = page.getByRole("img", { name: "Mira Sample" });
  await expect(picture).toHaveAttribute("src", MIRA);
  await expect(picture).toHaveJSProperty("naturalWidth", 180);
  await expect(picture).toHaveClass("shrink-0 rounded-full object-cover");
  expect(await picture.boundingBox()).toMatchObject({ width: 36, height: 36 });
  await expect(page.getByText("MS", { exact: true })).toHaveCount(0);
  expect(asked).toEqual([MIRA]);
});

test("DFND-0219 a person for whom Gravatar has no picture gets the initials, and the picture of the person before is gone at once", async ({
  page,
}) => {
  const asked = await standInForOthers(page, [MIRA]);
  await page.goto("/parts/avatar/gravatar");
  await expect(page.getByRole("img", { name: "Mira Sample" })).toBeVisible();

  // Whatever is drawn from here on: the name of the next person never stands with the earlier picture.
  await page.evaluate((earlier) => {
    new MutationObserver(() => {
      for (const picture of document.images)
        if (picture.alt !== "Mira Sample" && picture.src === earlier)
          document.body.dataset.mixed = picture.alt;
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
    });
  }, MIRA);
  await page.getByRole("button", { name: "Another person" }).click();
  await expect(page.getByText("JE", { exact: true })).toBeVisible();
  await expect.poll(() => asked).toEqual([MIRA, JOON]);
  await expect(page.getByText("JE", { exact: true })).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-mixed");
});

test("DFND-0220 a picture of one's own goes first and Gravatar is not asked; when it cannot be loaded the initials are drawn", async ({
  page,
}) => {
  const asked = await standInForOthers(page, [MIRA]);
  await page.goto("/parts/avatar/own-picture");
  await page.waitForLoadState("networkidle");
  const picture = page.getByRole("img", { name: "Mira Sample" });
  await expect(picture).toHaveAttribute("src", "/apple-touch-icon.png");
  expect(await picture.boundingBox()).toMatchObject({ width: 64, height: 64 });

  await page.goto("/parts/avatar/own-picture-gone");
  await expect(page.getByText("MS", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("img")).toHaveCount(0);
  expect(asked).toEqual([]);

  // An empty address is as none.
  await page.goto("/parts/avatar/own-picture-empty");
  await expect(picture).toHaveAttribute("src", MIRA);
});

test("DFND-0221 a page without https can make no code of an address: it asks nobody and draws the initials", async ({
  page,
}) => {
  const asked = await standInForOthers(page, [MIRA]);
  const faults: string[] = [];
  page.on("pageerror", (fault) => faults.push(fault.message));
  await page.addInitScript(() =>
    Object.defineProperty(crypto, "subtle", { value: undefined }),
  );
  await page.goto("/parts/avatar/gravatar");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Another person" }).click();
  await expect(page.getByText("JE", { exact: true })).toBeVisible();
  expect(asked).toEqual([]);
  expect(faults).toEqual([]);
});
