import { expect, test, type Page } from "@playwright/test";

/** Opens the list in this state of the sample data. */
async function openIn(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
  await page.goto("/parts/domains/tried");
}

test("the list of a shop's own domains reaches a page, and a domain can be entered and taken back", async ({
  page,
  baseURL,
}) => {
  const phase = page.getByTestId("domains-phase");
  const lines = page.getByRole("listitem");
  const press = (label: string) =>
    page.getByRole("button", { name: label }).click();
  const others = [
    "admin.example.com certifying",
    "www.example.com waiting",
    "shop.example.org elsewhere",
    "team.example.org taken",
  ];

  await openIn(page, "domains-several", baseURL);
  await expect(phase).toHaveText("ready");
  await expect(lines).toHaveText(["shop.example.com live", ...others]);
  await press("Enter");
  await expect(lines).toHaveText([
    "shop.example.com live",
    ...others,
    "new.example.com waiting",
  ]);
  await press("Take back");
  await expect(lines).toHaveText([...others, "new.example.com waiting"]);
  await expect(phase).toHaveText("ready");

  await openIn(page, "domains-failed", baseURL);
  await expect(phase).toHaveText("error");
  await expect(lines).toHaveCount(0);
});
