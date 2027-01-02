import assert from "node:assert/strict";
import { test } from "node:test";

import { kindOfPicture, PICTURE_KINDS } from "./picture-limits.ts";

/** One byte for each letter. */
const bytesOf = (letters: string) =>
  Uint8Array.from(Buffer.from(letters, "latin1"));

test("CPNL-0270 what a picture is stands in its first bytes", () => {
  const kinds = [
    "\x89PNG\r\n\x1a\n\0\0\0\rIHDR",
    "\xff\xd8\xff\xe0\0\x10JFIF",
    "RIFF\x0a\0\0\x80WEBPVP8 ",
    "GIF87a\x01\0\x01\0",
    "GIF89a\x01\0\x01\0",
  ].map((head) => kindOfPicture(bytesOf(head)));
  assert.deepEqual(kinds, [...PICTURE_KINDS, "image/gif"]);

  for (const other of [
    '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "%PDF-1.7\n",
    "GIF and PNG are names of pictures",
    "RIFF\x24\0\0\0WAVEfmt ",
    "\x89PNG",
    "",
  ])
    assert.equal(kindOfPicture(bytesOf(other)), null, other);
});
