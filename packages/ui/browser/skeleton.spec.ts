import { expect, test } from "@playwright/test";

test("DFND-0021 a grey shape has the corners and the size of its variant, a size that is given counts more, three of them stand one below the other, and a screen reader hears none", async ({
  page,
}) => {
  // The sheet leaves 24 pixels on each side, so a part has 400 in the middle.
  await page.setViewportSize({ width: 448, height: 844 });
  for (const { state, shapes } of [
    {
      state: "text",
      shapes: [{ y: 24, width: 400, height: 16, corner: "10px" }],
    },
    // Its width is given, its height is its own.
    {
      state: "line",
      shapes: [{ y: 24, width: 160, height: 8, corner: "3.35544e+07px" }],
    },
    {
      state: "rect",
      shapes: [{ y: 24, width: 192, height: 128, corner: "16px" }],
    },
    {
      state: "circle",
      shapes: [{ y: 24, width: 40, height: 40, corner: "3.35544e+07px" }],
    },
    {
      state: "three-lines",
      shapes: [24, 48, 72].map((y) => ({
        y,
        width: 400,
        height: 16,
        corner: "10px",
      })),
    },
  ]) {
    await page.goto(`/parts/skeleton/${state}`);
    const drawn = await page.locator(".skeleton").evaluateAll((elements) =>
      elements.map((element) => {
        const { y, width, height } = element.getBoundingClientRect();
        return {
          y,
          width,
          height,
          corner: getComputedStyle(element).borderRadius,
        };
      }),
    );
    expect(drawn, state).toEqual(shapes);
    const heard = await page.locator(".min-h-screen").ariaSnapshot();
    expect(heard, state).toBe("");
  }
});
