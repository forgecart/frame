import { expect, test, type Locator, type Page } from "@playwright/test";

const LOOKS = { light: "forgecart", dark: "forgecart-dark" } as const;
type Look = keyof typeof LOOKS;

/** Opens a state of the sheet and waits until the page has the theme of `look`. */
async function open(page: Page, state: string, look: Look) {
  await page.goto(`/parts/${state}?look=${look}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", LOOKS[look]);
}

/** The colours of a picture of a theme, as the browser works them out. */
function coloursOf(picture: Locator) {
  return picture.evaluate((element) => {
    const styleOf = (path: string) => {
      const found = element.querySelector(`:scope > ${path}`);
      if (found === null) throw new Error(`The picture has no ${path}.`);
      return getComputedStyle(found).backgroundColor;
    };
    const plate = "span:nth-child(1)";
    const card = "span:nth-child(2)";
    const ground = getComputedStyle(element);
    return {
      ground: ground.backgroundColor,
      light: ground.backgroundImage,
      plate: styleOf(plate),
      button: styleOf(`${card} > span:nth-child(1) > span:nth-child(2)`),
      quietBar: styleOf(`${card} > span:nth-child(2) > span:nth-child(1)`),
      bar: styleOf(`${card} > span:nth-child(2) > span:nth-child(2)`),
    };
  });
}

test("DFRM-0065 the small picture of a theme has the colours of its theme, whichever theme the page has", async ({
  page,
}) => {
  const coloursOn = async (state: Look, look: Look) => {
    await open(page, `theme-picture/${state}`, look);
    return coloursOf(page.locator(".fc-theme-picture"));
  };
  const obsidian = await coloursOn("dark", "light");
  const frosted = await coloursOn("light", "light");
  expect(await coloursOn("dark", "dark")).toEqual(obsidian);
  expect(await coloursOn("light", "dark")).toEqual(frosted);

  expect(obsidian.ground).toBe("rgb(8, 9, 12)");
  expect(frosted.ground).toBe("rgb(233, 235, 239)");
  for (const [place, colour] of Object.entries(obsidian))
    expect(colour, place).not.toBe(frosted[place as keyof typeof frosted]);
});

test("the choice shows each family that has a theme, and marks the theme of the page", async ({
  page,
}) => {
  const options = page.getByRole("group").getByRole("button");
  const marked = page.locator('[aria-pressed="true"]');

  for (const [look, name] of [
    ["light", "Frosted"],
    ["dark", "Obsidian"],
  ] as const) {
    await open(page, "theme-picker/rest", look);
    await expect(page.getByRole("group")).toHaveCount(1);
    await expect(
      page.getByRole("group", { name: "ForgeCart", exact: true }),
    ).toBeVisible();
    await expect(options).toHaveCount(3);
    for (const [index, label] of ["Frosted", "Obsidian", "System"].entries())
      await expect(options.nth(index)).toHaveAccessibleName(label);
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveAccessibleName(name);
    await expect(page.locator('[aria-pressed="false"]')).toHaveCount(2);
  }

  // Nobody chose a theme: the page follows the computer.
  await page.goto("/parts/theme-picker/rest");
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveAccessibleName("System");
});

test("a press on a picture changes the theme at once, and the browser remembers it", async ({
  page,
}) => {
  const html = page.locator("html");
  const marked = page.locator('[aria-pressed="true"]');
  await page.goto("/parts/theme-picker/rest");
  await page.waitForLoadState("networkidle");
  await expect(html).not.toHaveAttribute("data-theme");

  await page.getByRole("button", { name: "Obsidian" }).click();
  await expect(html).toHaveAttribute("data-theme", "forgecart-dark");
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveAccessibleName("Obsidian");

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(html).toHaveAttribute("data-theme", "forgecart-dark");
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveAccessibleName("Obsidian");

  await page.getByRole("button", { name: "System" }).click();
  await expect(html).not.toHaveAttribute("data-theme");
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveAccessibleName("System");
});

test("the picture of System is half light and half dark", async ({ page }) => {
  await open(page, "theme-picker/rest", "light");
  const system = page.getByRole("button", { name: "System", exact: true });
  const pictures = system.locator(".fc-theme-picture");
  await expect(pictures).toHaveCount(2);
  const [light, dark] = [pictures.nth(0), pictures.nth(1)];
  await expect(light).toHaveAttribute("data-theme", "forgecart");
  await expect(dark).toHaveAttribute("data-theme", "forgecart-dark");

  // The dark one lies over the light one and is cut off at an angle.
  expect(await dark.boundingBox()).toEqual(await light.boundingBox());
  await expect(light).toHaveCSS("clip-path", "none");
  await expect(dark).toHaveCSS(
    "clip-path",
    "polygon(58% 0px, 100% 0px, 100% 100%, 42% 100%)",
  );

  expect(await system.ariaSnapshot()).toBe('- button "System"');
});
