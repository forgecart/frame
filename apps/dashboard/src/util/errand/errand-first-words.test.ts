import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  StreamToolLine,
  StreamToolStatus,
} from "../../type/stream/stream.types.ts";
import { wordsOfCall } from "../stream/stream-tool-label.ts";
import { isReadAtOnce } from "./errand-first-words.ts";

const UPDATE_PRODUCT =
  '{"do":"call","calls":[{"call":"admin.v1.ProductService/UpdateProduct"}]}';

/** A tool the assistant called, and what it was called with. */
function calls(
  tool: string,
  status: StreamToolStatus = "done",
  input: string | null = null,
): StreamToolLine {
  return {
    kind: "tool",
    entryId: tool,
    toolId: tool,
    lane: null,
    status,
    ...wordsOfCall(tool, input),
  };
}

test("CPNL-0301 words are read at once that tell something, and not where a change or a check mark is among them", () => {
  for (const words of ["You", "12", "Heute", "你", "## Sales", "👋 Hi"])
    assert.equal(isReadAtOnce(words, []), true, words);

  const tellNothing = ["", " ", "\n\n", "-", "…", "👋", "✓"];
  const sayDone = [
    "✓ The mug costs",
    "✅ Done",
    "**✓ The mug** costs",
    "I changed two of them:\n\n- ✓ The mug",
  ];
  for (const words of [...tellNothing, ...sayDone])
    assert.equal(isReadAtOnce(words, []), false, words);

  const opensPage: StreamToolLine = { ...calls("read_file"), acts: "screen" };
  assert.equal(isReadAtOnce("You have", [calls("read_file"), opensPage]), true);
  assert.equal(
    isReadAtOnce("I could not", [calls("engine", "failed", UPDATE_PRODUCT)]),
    true,
  );
  for (const status of ["done", "running"] as const) {
    const update = calls("engine", status, UPDATE_PRODUCT);
    assert.equal(isReadAtOnce("The mug", [update]), false, status);
    const edit = calls("edit_file", status);
    assert.equal(isReadAtOnce("The mug", [edit]), false, status);
  }
});
