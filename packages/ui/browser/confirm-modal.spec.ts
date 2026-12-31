import { expect, test, type Page } from "@playwright/test";

/** The question of a state of the sheet, once its page can be used. */
async function open(page: Page, state: string) {
  await page.goto(`/parts/confirm-modal/${state}?look=light`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return page.getByRole("alertdialog");
}

test("DFND-0025 title and message stand there, the button that does it is red and says `Delete`; it and `Cancel` each call their own function once", async ({
  page,
}) => {
  const question = await open(page, "delete");
  await expect(question).toHaveAccessibleName("Delete this product?");
  await expect(question).toContainText(
    "It is removed from your store. This cannot be undone.",
  );
  await expect(question.locator(".lucide--alert-circle")).toBeVisible();
  const confirm = page.getByTestId("confirm-modal-confirm");
  await expect(confirm).toHaveText("Delete");
  await expect(confirm).toHaveClass("btn btn-sm gap-2 btn-error");
  await confirm.click();
  await expect(page.getByText("Confirmed")).toHaveCount(1);
  await expect(page.getByText("Cancelled")).toHaveCount(0);

  await page.getByTestId("confirm-modal-cancel").click();
  await expect(page.getByText("Cancelled")).toHaveCount(1);
  await expect(page.getByText("Confirmed")).toHaveCount(1);
  await expect(question).toHaveCount(0);

  // What deletes nothing has another colour and no sign.
  await open(page, "plain");
  await expect(confirm).toHaveText("Leave");
  await expect(confirm).toHaveClass("btn btn-sm gap-2 btn-primary");
  await expect(question.locator(".iconify")).toHaveCount(0);
});

test("DFND-0024 Escape cancels once, and the key goes no further, so a window around the question stays open", async ({
  page,
}) => {
  const question = await open(page, "delete");
  await page.evaluate(() => {
    const around = document.createElement("dialog");
    around.append(...document.querySelectorAll(".min-h-screen"));
    document.body.append(around);
    around.showModal();
    document.body.addEventListener("keydown", ({ key }) => {
      document.body.dataset.heard = key;
    });
  });
  const around = page.locator("dialog");
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(page.getByText("Cancelled")).toHaveCount(1);
  await expect(around).toHaveAttribute("open");
  await expect(page.locator("body")).not.toHaveAttribute("data-heard");

  // The next one is the window's.
  await page.keyboard.press("Escape");
  await expect(around).not.toHaveAttribute("open");
  await expect(page.locator("body")).toHaveAttribute("data-heard", "Escape");
});

test("the question leaves Escape to what lies over it, and hears none while its page is out of sight", async ({
  page,
}) => {
  const question = await open(page, "delete");
  await page.evaluate(() => {
    const over = document.createElement("dialog");
    document.body.append(over);
    over.showModal();
  });
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toHaveAttribute("open");
  await expect(question).toBeVisible();

  await page.locator(".min-h-screen").evaluate((sheet) => {
    sheet.dataset.streamTurnLeft = "";
  });
  await expect(question).toBeHidden();
  await page.keyboard.press("Escape");
  await page.locator(".min-h-screen").evaluate((sheet) => {
    delete sheet.dataset.streamTurnLeft;
  });
  await expect(question).toBeVisible();
  await expect(page.getByText("Cancelled")).toHaveCount(0);
});

test("DFND-0047 the question takes the focus to `Cancel` and gives it back to the button that opened it; while it is busy neither Escape nor a press beside it closes it", async ({
  page,
}) => {
  const question = await open(page, "delete");
  const cancel = page.getByTestId("confirm-modal-cancel");
  await expect(cancel).toBeFocused();
  await cancel.press("Enter");
  await expect(question).toHaveCount(0);

  const opener = page.getByRole("button", { name: "Ask again" });
  await opener.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(opener).toBeFocused();

  await open(page, "busy");
  await expect(page.getByTestId("confirm-modal-confirm")).toHaveText(
    "Deleting…",
  );
  await expect(cancel).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  await expect(page.getByText("Cancelled")).toHaveCount(0);
  await expect(question).toBeVisible();
});

test("a press beside the question cancels, the second half of a double press does not", async ({
  page,
}) => {
  const question = await open(page, "delete");
  await page.locator(".modal-backdrop").dispatchEvent("click", { detail: 2 });
  await expect(question).toBeVisible();
  await expect(page.getByText("Cancelled")).toHaveCount(0);
  await page.mouse.click(5, 5);
  await expect(question).toHaveCount(0);
  await expect(page.getByText("Cancelled")).toHaveCount(1);
});
