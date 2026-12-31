import assert from "node:assert/strict";
import { test } from "node:test";

import { english, textsIn } from "./words.ts";

test("DFND-0013 a part takes its texts by key in English, another language with all keys takes their place, and one that lacks a key does not pass the types", () => {
  const words = english(
    {
      saving: "Saving…",
      left: (days: number) => `${days} days left`,
    },
    {
      de: {
        saving: "Wird gespeichert…",
        left: (days) => `Noch ${days} Tage`,
      },
    },
  );
  assert.equal(textsIn(words, "en").saving, "Saving…");
  assert.equal(textsIn(words, "en").left(3), "3 days left");
  assert.equal(textsIn(words, "de").saving, "Wird gespeichert…");
  assert.equal(textsIn(words, "de").left(3), "Noch 3 Tage");
  assert.equal(textsIn(words, "constructor").saving, "Saving…");

  // `pnpm types` is red when one of these two passes.
  // @ts-expect-error German has no text for `closed`.
  english({ saving: "Saving…", closed: "Closed" }, { de: { saving: "…" } });
  // @ts-expect-error The sentence is made of a number.
  assert.equal(textsIn(words, "en").left("3"), "3 days left");
});
