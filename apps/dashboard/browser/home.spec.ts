import { expect, test } from "./dashboard-test.ts";

test("HOME-0030 Home has its title and its path, the same for each person and each shop, without a sentence, a grey shape or a failed state", async ({
  page,
  baseURL,
}) => {
  const home = page.getByTestId("ov5-page");
  const drawn: string[] = [];
  for (const value of ["signed-in", "second-person", "shop-without-name"]) {
    await page
      .context()
      .addCookies([{ name: "frame-sample", value, url: baseURL }]);
    await page.goto("/dashboard");
    await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
    await page.waitForLoadState("networkidle");

    await expect(home.locator("> *"), value).toHaveCount(1);
    await expect(home.locator("> *")).toHaveAttribute(
      "data-testid",
      "page-header",
    );
    await expect(home.getByRole("heading", { level: 1 })).toHaveText(["Home"]);
    const path = home.getByRole("navigation", { name: "Breadcrumb" });
    await expect(path.getByRole("listitem")).toHaveText(["Home"]);
    await expect(home.locator("p, .skeleton")).toHaveCount(0);
    await expect(home.getByRole("alert")).toHaveCount(0);
    drawn.push(await home.evaluate((element) => element.outerHTML));
  }
  expect(drawn).toEqual([drawn[0], drawn[0], drawn[0]]);
});
