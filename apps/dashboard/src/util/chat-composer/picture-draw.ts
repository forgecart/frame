import type { OutgoingPicture } from "@frame/data/chat/chats.ts";
import { kindOfPicture } from "@frame/data/chat/picture-limits.ts";

import type { PictureSource, PictureStep } from "./picture-fit.ts";

/** Reads a picture, makes something of it and gives its memory back. A photograph of a phone stands upright. */
async function withBitmap<T>(
  { kind, bytes }: Pick<PictureSource, "kind" | "bytes">,
  make: (bitmap: ImageBitmap) => T | Promise<T>,
): Promise<T> {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: kind }), {
    imageOrientation: "from-image",
  });
  try {
    return await make(bitmap);
  } finally {
    bitmap.close();
  }
}

/** The picture in a file, or null where the browser cannot read one. What the file says of itself is not asked. */
export async function sourceOf(file: Blob): Promise<PictureSource | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = kindOfPicture(bytes);
    if (kind === null) return null;
    return await withBitmap({ kind, bytes }, ({ width, height }) => ({
      kind,
      bytes,
      width,
      height,
    }));
  } catch {
    return null;
  }
}

/** What stands on the canvas, as a file. A browser that cannot write `kind` gives a PNG. */
function written(
  canvas: HTMLCanvasElement,
  kind: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("The canvas was not written.")),
      kind,
      quality,
    );
  });
}

/** Draws a picture with `side` as its longer side, or with its own where that is shorter. */
export function drawPicture(
  source: PictureSource,
  { side, quality }: PictureStep,
): Promise<OutgoingPicture> {
  return withBitmap(source, async (bitmap) => {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("There is no canvas to draw on.");
    pen.imageSmoothingQuality = "high";
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let blob = await written(canvas, "image/webp", quality);
    if (blob.type !== "image/webp") {
      // A JPEG shows nothing through: what was clear would be black.
      pen.globalCompositeOperation = "destination-over";
      pen.fillStyle = "white";
      pen.fillRect(0, 0, canvas.width, canvas.height);
      blob = await written(canvas, "image/jpeg", quality);
    }
    return { kind: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()) };
  });
}
