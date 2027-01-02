import { expect, test } from "@playwright/test";

import { trialProject } from "../../../tools/trial-project.ts";

const PAGE = `export default function Page() {
  return <h1>About us</h1>;
}
`;

test("FRLS-0012 a page in the merchant's folder of the storefront opens at its address inside the storefront's own frame", async ({
  page,
}) => {
  // The app is built first.
  test.setTimeout(180_000);
  const trial = await trialProject({
    "apps/storefront/src/app/(custom)/about/page.tsx": PAGE,
  });
  try {
    await trial.build("storefront");
    const { address } = await trial.start("storefront");

    const answer = await page.goto(`${address}/about`);
    expect(answer?.status()).toBe(200);
    await expect(
      page.locator("main").getByRole("heading", { name: "About us" }),
    ).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
  } finally {
    await trial.remove();
  }
});
