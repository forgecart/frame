import assert from "node:assert/strict";
import { test } from "node:test";

import { threadTitleOf } from "./chat-session-summary.util.ts";

test("a conversation without a title has a name too", () => {
  for (const title of ["Make it blue", " Make it blue ", "蓝色", "😀", "?"])
    assert.equal(threadTitleOf(title), title);
  for (const title of ["", "   ", "\n\t", "\u00a0", "\u200b\u200d", "\ufeff"])
    assert.equal(
      threadTitleOf(title),
      "Untitled conversation",
      JSON.stringify(title),
    );
});
