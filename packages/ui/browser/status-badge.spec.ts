import { expect, test } from "@playwright/test";

/** Runs in the page: how many lines the text of a pill takes, and whether it is no taller than the pill. */
function lineOf(pill: Element) {
  const text = document.createRange();
  text.selectNodeContents(pill);
  const tops = Array.from(text.getClientRects())
    .filter((box) => box.width > 0)
    .map((box) => Math.round(box.top));
  const textHeight = Math.round(text.getBoundingClientRect().height);
  const pillHeight = Math.round(pill.getBoundingClientRect().height);
  return {
    label: pill.textContent,
    lines: new Set(tops).size,
    textWithinPill: textHeight <= pillHeight,
  };
}

test("ODPG-0020 a badge in a box without width holds a label with a space or a hyphen on one line", async ({
  page,
}) => {
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/parts/status-badge/no-width");
    const pills = page.locator(".badge");
    await expect(pills).toHaveCount(4);
    expect(await pills.locator("..").first().boundingBox()).toMatchObject({
      width: 0,
    });
    // Nothing but the rule of the style sheet holds the line of the last one.
    await expect(pills.last()).toHaveClass("badge badge-sm");

    const drawn = [];
    for (const pill of await pills.all())
      drawn.push(await pill.evaluate(lineOf));
    expect(drawn, `${size.width} wide`).toEqual(
      [
        "Waiting for your entry",
        "Getting its certificate",
        "on-hold",
        "Waiting for your entry",
      ].map((label) => ({ label, lines: 1, textWithinPill: true })),
    );
  }
});

test("ODPG-0021 each tone has its classes, the turning ring takes the place of the sign, and an unknown value is drawn as itself in grey", async ({
  page,
}) => {
  const SIGN = "iconify lucide--check size-3.5";
  const RING =
    "iconify lucide--loader-circle size-3.5 motion-safe:animate-spin";
  for (const { state, value, tone, classes, inside } of [
    {
      state: "neutral",
      value: "draft",
      tone: "neutral",
      classes: "badge-ghost",
      inside: ["Draft"],
    },
    {
      state: "info",
      value: "securing",
      tone: "info",
      classes: "badge-soft badge-info",
      inside: ["Getting its certificate"],
    },
    {
      state: "success",
      value: "live",
      tone: "success",
      classes: "badge-soft badge-success",
      inside: ["Live"],
    },
    {
      state: "warning",
      value: "waiting",
      tone: "warning",
      classes: "badge-soft badge-warning",
      inside: ["Waiting for your entry"],
    },
    {
      state: "error",
      value: "taken",
      tone: "error",
      classes: "badge-soft badge-error",
      inside: ["Used by another store"],
    },
    {
      state: "with-icon",
      value: "live-with-icon",
      tone: "success",
      classes: "badge-soft badge-success",
      inside: [SIGN, "Live"],
    },
    {
      state: "turning",
      value: "securing-with-icon",
      tone: "info",
      classes: "badge-soft badge-info",
      inside: [RING, "Getting its certificate"],
    },
    {
      state: "unknown",
      value: "on-hold",
      tone: "neutral",
      classes: "badge-ghost",
      inside: ["on-hold"],
    },
  ]) {
    await page.goto(`/parts/status-badge/${state}`);
    const badge = page.locator(".badge");
    await expect(badge, state).toHaveClass(
      `badge badge-sm ${classes} gap-1 whitespace-nowrap`,
    );
    await expect(badge, state).toHaveAttribute("data-state", value);
    await expect(badge, state).toHaveAttribute("data-tone", tone);

    // In their order: the classes of a sign, and the word as it is.
    const drawn = await badge.evaluate((pill) =>
      Array.from(pill.childNodes, (node) =>
        node instanceof Element ? node.className : node.textContent,
      ),
    );
    expect(drawn, state).toEqual(inside);
    for (const sign of await badge.locator(".iconify").all()) {
      await expect(sign, state).toHaveAttribute("aria-hidden", "true");
      // Not its box, which grows and shrinks while the ring turns.
      await expect(sign, state).toHaveCSS("width", "14px");
      await expect(sign, state).toHaveCSS("height", "14px");
    }
  }
});
