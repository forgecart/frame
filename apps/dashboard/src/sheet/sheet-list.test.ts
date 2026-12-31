import assert from "node:assert/strict";
import { test } from "node:test";

import { sheetOf } from "./sheet-list.ts";

const state = (name: string) => ({ name, draw: () => name });

test("the sheet has each part once, by the name of its file, in the order of the alphabet", () => {
  const sheet = sheetOf({
    "../../../../packages/ui/src/atom/toast/toast.states.ts": [state("info")],
    "../molecule/page-header/page-header.states.ts": [
      state("page"),
      state("section"),
    ],
  });
  assert.deepEqual(
    [...sheet].map(([part, states]) => [part, states.map(({ name }) => name)]),
    [
      ["page-header", ["page", "section"]],
      ["toast", ["info"]],
    ],
  );
});

test("two parts, or two states of a part, with one name stop the build", () => {
  assert.throws(
    () =>
      sheetOf({
        "../atom/toast/toast.states.ts": [state("info")],
        "../molecule/toast/toast.states.ts": [state("info")],
      }),
    /Two parts have the name toast/,
  );
  assert.throws(
    () =>
      sheetOf({
        "../atom/toast/toast.states.ts": [state("info"), state("info")],
      }),
    /Two states of the part toast have one name/,
  );
});
