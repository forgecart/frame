import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { trialProject } from "../../../tools/trial-project.ts";
import { expect, test } from "./dashboard-test.ts";

const README = join(import.meta.dirname, "../src/custom/README.md");

/** The text of a file of the example in the README, which a merchant copies from there. */
function exampleIn(readme: string, path: string): string {
  const [, rest] = readme.split(`\n\`${path}\` `);
  const text = /^[^\n]+\n\n```tsx?\n(.*?)```\n/s.exec(rest ?? "")?.[1];
  if (text === undefined) throw new Error(`The README shows no ${path}.`);
  return text;
}

test("FRLS-0013 a page in the merchant's folder of the dashboard opens at its address for a person who is signed in", async ({
  page,
}) => {
  // The app is built first.
  test.setTimeout(180_000);
  const readme = await readFile(README, "utf8");
  const trial = await trialProject({
    "apps/dashboard/src/custom/reports/page.ts": exampleIn(
      readme,
      "reports/page.ts",
    ),
    "apps/dashboard/src/custom/reports/reports.tsx": exampleIn(
      readme,
      "reports/reports.tsx",
    ),
  });
  try {
    await trial.build("dashboard");
    const { address } = await trial.start("dashboard", {
      FRAME_SAMPLE_DATA: "1",
    });

    await page.goto(`${address}/dashboard/reports`);
    await expect(
      page.getByRole("article").getByRole("heading", { name: "Reports" }),
    ).toBeVisible();

    await page
      .context()
      .addCookies([
        { name: "frame-sample", value: "signed-out", url: address },
      ]);
    await page.goto(`${address}/dashboard/reports`);
    await expect(page).toHaveURL(
      `${address}/_forgecart/sign-in?return=%2Fdashboard%2Freports`,
    );
  } finally {
    await trial.remove();
  }
});
