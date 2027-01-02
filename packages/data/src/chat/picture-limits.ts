/** What a picture of a message can be. */
export const PICTURE_KINDS = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;
export type PictureKind = (typeof PICTURE_KINDS)[number];

/** How many pictures the engine takes with one message. */
export const MOST_PICTURES = 4;
/** How many bytes they have together at most. */
export const MOST_PICTURE_BYTES = 590_000;
/** How many pixels a side of each has at most. */
export const MOST_PICTURE_SIDE = 3_000;

/** How the files of each kind begin, two digits for a byte. */
const BEGINNINGS: readonly (readonly [PictureKind, RegExp])[] = [
  ["image/png", /^89504e470d0a1a0a/],
  ["image/jpeg", /^ffd8ff/],
  // RIFF, four bytes with the length, WEBP.
  ["image/webp", /^52494646.{8}57454250/],
  // GIF87a or GIF89a.
  ["image/gif", /^474946383[79]61/],
];
const LONGEST_BEGINNING = 12;

/** The kind of a picture by the first bytes of its file, or null where it is none of the four. */
export function kindOfPicture(head: Uint8Array): PictureKind | null {
  const begins = Array.from(head.subarray(0, LONGEST_BEGINNING), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return BEGINNINGS.find(([, form]) => form.test(begins))?.[0] ?? null;
}
