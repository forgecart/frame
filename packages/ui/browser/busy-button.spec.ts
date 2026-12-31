import { expect, test } from "@playwright/test";

test("DFND-0019 a busy button shows the spinner and its busy word and cannot be pressed, and at rest it shows icon and label and calls once for a press", async ({
  page,
}) => {
  // The button of a message has no name.
  const button = page.getByRole("button", { name: /./ });
  // What the button calls shows this message.
  const calls = page.getByText("Product saved");

  await page.goto("/parts/busy-button/busy");
  await page.waitForLoadState("networkidle");
  await expect(button).toHaveText("Saving…");
  await expect(button.locator(".loading-spinner")).toBeVisible();
  await expect(button.locator(".iconify")).toHaveCount(0);
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).toBeDisabled();
  await button.click({ force: true });
  await button.dispatchEvent("click");
  await expect(calls).toHaveCount(0);

  await page.goto("/parts/busy-button/with-icon");
  await page.waitForLoadState("networkidle");
  await expect(button).toHaveText("Add product");
  await expect(button.locator(".iconify")).toBeVisible();
  await expect(button.locator(".loading")).toHaveCount(0);
  await expect(button).not.toHaveAttribute("aria-busy");
  await button.click();
  await expect(calls).toHaveCount(1);

  await page.goto("/parts/busy-button/disabled");
  await expect(button).toHaveText("Save");
  await expect(button).toBeDisabled();
});
