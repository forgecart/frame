import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  StreamAnswerLine,
  StreamToolStatus,
} from "../../type/stream/stream.types.ts";
import { wordsOfCall } from "../stream/stream-tool-label.ts";
import { errandEnd } from "./errand-end.ts";

/** What the assistant wrote. */
function says(text: string): StreamAnswerLine {
  return { kind: "text", entryId: text, text };
}

/** A tool it called. */
function calls(
  tool: string,
  status: StreamToolStatus = "done",
): StreamAnswerLine {
  return {
    kind: "tool",
    entryId: tool,
    toolId: tool,
    lane: null,
    status,
    ...wordsOfCall(tool, null),
  };
}

const DONE = "✓ The button on the Home page now says Play now.";
const NOT_YET = "The change to the Home page is not on the site yet.";

test("CPNL-0303 the last words say how an errand ended, and the first sentence that says more than done is confirmed", () => {
  const edit = calls("edit_file");
  const look = calls("read_file");

  // The check mark of the last words makes the end quiet, and they are confirmed.
  for (const [words, confirmation] of [
    [DONE, "The button on the Home page now says Play now."],
    ["✓ Done! The title is larger now.", "The title is larger now."],
    [
      "I looked at it.\n\n✓ The title is larger now:",
      "The title is larger now",
    ],
  ] as const)
    assert.deepEqual(errandEnd([edit, says(words)], "complete"), {
      kind: "quiet",
      confirmation,
    });

  // Any other last words are something to say, also behind a change.
  for (const last of [
    NOT_YET,
    "The title is new on Home and About. Contact has no title I could change.",
    "Which of the two pictures do you mean?",
    "The button on the Home page now says Play now.",
  ])
    assert.deepEqual(
      errandEnd([edit, says(last)], "complete"),
      { kind: "speaks" },
      last,
    );
  assert.deepEqual(
    errandEnd([edit, says(DONE), edit, says(NOT_YET)], "complete"),
    { kind: "speaks" },
  );

  // Without words it goes by what was done.
  assert.deepEqual(errandEnd([look, edit], "complete"), {
    kind: "quiet",
    confirmation: null,
  });
  assert.deepEqual(errandEnd([look], "complete"), { kind: "silent" });
  assert.deepEqual(
    errandEnd([look, calls("edit_file", "failed")], "complete"),
    {
      kind: "silent",
    },
  );

  // A reply that did not come to its end confirms nothing.
  assert.deepEqual(errandEnd([edit, says(DONE)], "stopped"), {
    kind: "stopped",
  });
  assert.deepEqual(errandEnd([edit, says(DONE)], "broken"), { kind: "speaks" });
});
