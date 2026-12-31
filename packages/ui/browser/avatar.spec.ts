import { expect, test } from "@playwright/test";

test("DFND-0020 the avatar draws two letters of a name, or a question mark for none, in the size asked for, and asks no address for a picture", async ({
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
