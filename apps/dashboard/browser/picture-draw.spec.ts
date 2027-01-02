import { expect, test, type Page } from "@playwright/test";

/** Opens the field for a file, with the two lines below it. */
async function open(page: Page) {
  await page.goto("/parts/picture-draw/tried?look=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "forgecart");
  return {
    read: page.getByText("Read: "),
    drawn: page.getByText("Drawn: "),
  };
}

/** Makes a picture in the page and gives it to the field, a JPEG with the mark of a camera that was held a quarter turn. */
function give(page: Page, kind: string, width: number, height: number) {
  return page.evaluate(
    async ([type, wide, high]) => {
      const canvas = document.createElement("canvas");
      canvas.width = wide;
      canvas.height = high;
      const pen = canvas.getContext("2d")!;
      pen.fillStyle = "teal";
      pen.fillRect(0, 0, wide / 2, high);
      const blob = await new Promise<Blob | null>((made) =>
        canvas.toBlob(made, type),
      );
      const parts: BlobPart[] = [blob!];
      if (type === "image/jpeg") {
        // Behind the first two bytes: a block of Exif with one entry, the direction, which is 6.
        const mark = [
          [0xff, 0xe1, 0, 34],
          [0x45, 0x78, 0x69, 0x66, 0, 0],
          [0x4d, 0x4d, 0, 42, 0, 0, 0, 8],
          [0, 1],
          [0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0],
          [0, 0, 0, 0],
        ].flat();
        parts.splice(
          0,
          1,
          blob!.slice(0, 2),
          new Uint8Array(mark),
          blob!.slice(2),
        );
      }
      const carried = new DataTransfer();
      // Its name and what it says of its kind are wrong, and nobody asks them.
      carried.items.add(new File(parts, "notes.txt", { type: "text/plain" }));
      const field = document.querySelector<HTMLInputElement>("[type=file]")!;
      field.files = carried.files;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [kind, width, height] as const,
  );
}

test("CPNL-0279 a large picture is made smaller, and a photograph stands upright", async ({
  page,
}) => {
  const { read, drawn } = await open(page);
  await give(page, "image/png", 4_000, 3_000);
  await expect(read).toHaveText(/^Read: image\/png, 4000 x 3000, \d+ bytes$/);
  await expect(drawn).toHaveText(
    /^Drawn: image\/webp, 1568 x 1176, [1-9]\d* bytes$/,
  );

  await give(page, "image/jpeg", 40, 20);
  await expect(read).toHaveText(/^Read: image\/jpeg, 20 x 40, \d+ bytes$/);
  await expect(drawn).toHaveText(/^Drawn: image\/webp, 20 x 40, \d+ bytes$/);
});

test("a browser that cannot write WebP writes a JPEG, on white", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const own = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (told, kind, quality) {
      own.call(
        this,
        (blob) => {
          // The right half was left clear.
          if (kind === "image/jpeg" && document.querySelector("label"))
            document.body.dataset.corner = this.getContext("2d")!
              .getImageData(this.width - 1, 0, 1, 1)
              .data.join(" ");
          told(blob);
        },
        kind === "image/webp" ? "image/png" : kind,
        quality,
      );
    };
  });
  const { drawn } = await open(page);
  await give(page, "image/png", 40, 20);
  await expect(drawn).toHaveText(/^Drawn: image\/jpeg, 40 x 20, \d+ bytes$/);
  await expect(page.locator("body")).toHaveAttribute(
    "data-corner",
    "255 255 255 255",
  );
});
