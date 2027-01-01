import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  StreamAnswerLine,
  StreamCrash,
  StreamQuietLine,
  StreamToolLine,
  StreamToolStatus,
} from "../../type/stream/stream.types.ts";
import { answerBlocks, toolRunView } from "./stream-answer-blocks.ts";
import type { ToolWords } from "./stream-tool-label.ts";

const SEARCH: ToolWords = {
  running: "Searching the Admin API",
  done: "Searched the Admin API",
  failed: "Could not search the Admin API",
  unfinished: "Did not finish searching the Admin API",
  icon: "lucide--search",
};

const LIST: ToolWords = {
  running: "Listing orders",
  done: "Listed orders",
  failed: "Could not list orders",
  unfinished: "Did not finish listing orders",
  icon: "lucide--list",
};

const LIVE_TONE = "skeleton skeleton-text bg-base-content/50";

const NOTHING_SHOWN: ReadonlyMap<string, string> = new Map();

const text = (entryId: string, words: string): StreamAnswerLine => ({
  kind: "text",
  entryId,
  text: words,
});

const growing = (entryId: string, words: string): StreamAnswerLine => ({
  kind: "text",
  entryId,
  text: words,
  isGrowing: true,
});

const tool = (
  entryId: string,
  status: StreamToolStatus,
  words: ToolWords = LIST,
  rest: Partial<StreamToolLine> = {},
): StreamToolLine => ({
  kind: "tool",
  entryId,
  toolId: `call-${entryId}`,
  lane: null,
  words,
  detail: null,
  status,
  ...rest,
});

test("CPNL-0153 all steps between two texts are one row under the key of the first", () => {
  const first = tool("e2", "done", SEARCH);
  const second = tool("e3", "done", LIST, { lane: "Storefront designer" });
  const later = tool("e5", "running");
  assert.deepEqual(
    answerBlocks(
      [
        text("e1", "Let me look."),
        first,
        second,
        text("e4", "Found them."),
        later,
      ],
      NOTHING_SHOWN,
    ),
    [
      { kind: "prose", key: "e1", text: "Let me look." },
      { kind: "tools", key: "e2", steps: [first, second] },
      { kind: "prose", key: "e4", text: "Found them." },
      { kind: "tools", key: "e5", steps: [later] },
    ],
  );

  assert.deepEqual(
    answerBlocks([text("e1", "First."), text("e2", "Second.")], NOTHING_SHOWN),
    [
      { kind: "prose", key: "e1", text: "First." },
      { kind: "prose", key: "e2", text: "Second." },
    ],
  );

  for (const between of [text("t", "  \n "), growing("t", "Not shown yet")])
    assert.deepEqual(answerBlocks([first, between, second], NOTHING_SHOWN), [
      { kind: "tools", key: "e2", steps: [first, second] },
    ]);

  const quiet: StreamQuietLine = {
    kind: "quiet",
    entryId: "q",
    says: "end",
    text: "The answer was stopped.",
  };
  const crash: StreamCrash = {
    leftVersion: 8,
    liveVersion: 7,
    stillBroken: false,
    state: "working",
    endCode: null,
  };
  assert.deepEqual(answerBlocks([first, quiet, second], NOTHING_SHOWN), [
    { kind: "tools", key: "e2", steps: [first] },
    { kind: "quiet", key: "q", says: "end", text: "The answer was stopped." },
    { kind: "tools", key: "e3", steps: [second] },
  ]);
  assert.deepEqual(
    answerBlocks(
      [first, { kind: "crash", entryId: "c", crash, at: 5 }, second],
      NOTHING_SHOWN,
    ),
    [
      { kind: "tools", key: "e2", steps: [first] },
      { kind: "crash", key: "c", crash, at: 5 },
      { kind: "tools", key: "e3", steps: [second] },
    ],
  );
});

test("an answer with no line yet draws nothing", () => {
  assert.deepEqual(answerBlocks([], NOTHING_SHOWN), []);
});

test("a growing text says what can be shown of it, and nothing while that is blank", () => {
  const before = tool("e1", "done");
  const after = tool("e3", "done");
  const lines = [before, growing("e2", "Here is **the wh"), after];
  assert.deepEqual(answerBlocks(lines, new Map([["e2", "Here is"]])), [
    { kind: "tools", key: "e1", steps: [before] },
    { kind: "prose", key: "e2", text: "Here is", isGrowing: true },
    { kind: "tools", key: "e3", steps: [after] },
  ]);
  assert.deepEqual(answerBlocks(lines, new Map([["e2", " \n"]])), [
    { kind: "tools", key: "e1", steps: [before, after] },
  ]);
});

test("CPNL-0154 at rest one step reads as itself and several as a count, with how many failed and how many did not finish", () => {
  for (const [status, label, done] of [
    ["done", "Listed orders", true],
    ["failed", "Could not list orders", true],
    ["unfinished", "Did not finish listing orders", false],
  ] as const) {
    const view = toolRunView([tool("a", status)], false);
    assert.equal(view.live, false);
    assert.equal(view.label, label);
    assert.equal(view.tone, "");
    assert.equal(view.done, done);
  }

  const done = [tool("a", "done", SEARCH), tool("b", "done")];
  const failed = tool("c", "failed");
  const unfinished = tool("d", "unfinished");
  for (const [steps, label, endsWithDone] of [
    [done, "Used 2 tools", true],
    [[...done, failed], "Used 3 tools · 1 failed", true],
    [[...done, unfinished], "Used 3 tools · 1 unfinished", false],
    [
      [...done, failed, unfinished],
      "Used 4 tools · 1 failed · 1 unfinished",
      false,
    ],
  ] as const) {
    const view = toolRunView(steps, false);
    assert.equal(view.label, label);
    assert.equal(view.done, endsWithDone);
  }
});

test("CPNL-0155 while something runs the row reads the last step that runs, and between two steps what the last one did", () => {
  for (const [steps, last, label] of [
    [
      [tool("a", "running", SEARCH), tool("b", "running")],
      true,
      "Listing orders…",
    ],
    [
      [tool("a", "running", SEARCH), tool("b", "done")],
      false,
      "Searching the Admin API…",
    ],
    [[tool("a", "done", SEARCH), tool("b", "done")], true, "Listed orders"],
  ] as const) {
    const view = toolRunView(steps, last);
    assert.equal(view.live, true);
    assert.equal(view.label, label);
    assert.equal(view.tone, LIVE_TONE);
    assert.equal(view.done, false);
  }
});

test("each step has the words, the icon and the ink of where it stands", () => {
  const { steps } = toolRunView(
    [
      tool("a", "done", SEARCH, { detail: "orders waiting to ship" }),
      tool("b", "running"),
      tool("c", "failed"),
      tool("d", "unfinished"),
    ],
    false,
  );
  const none = { detail: null, asked: null, came: null, parts: [] };
  assert.deepEqual(steps, [
    {
      ...none,
      key: "a",
      status: "done",
      label: "Searched the Admin API",
      detail: "orders waiting to ship",
      icon: "lucide--search",
      tone: "text-base-content/80",
    },
    {
      ...none,
      key: "b",
      status: "running",
      label: "Listing orders…",
      icon: "lucide--loader-circle animate-spin motion-reduce:animate-none",
      tone: "text-base-content/80",
    },
    {
      ...none,
      key: "c",
      status: "failed",
      label: "Could not list orders",
      icon: "lucide--circle-x text-error",
      tone: "text-error",
    },
    {
      ...none,
      key: "d",
      status: "unfinished",
      label: "Did not finish listing orders",
      icon: "lucide--circle-slash",
      tone: "text-base-content/60",
    },
  ]);
});

test("a step says which lane made the call, before what it is doing", () => {
  const view = toolRunView(
    [tool("a", "running", LIST, { lane: "Storefront designer" })],
    false,
  );
  assert.equal(view.label, "Storefront designer · Listing orders…");
  assert.equal(view.steps[0]?.label, "Storefront designer · Listing orders…");
});

test("a step keeps what was asked and what came back, and each of its parts reads as the step stands", () => {
  const asked = { text: "{}", isCut: false };
  const came = { text: "[1, 2", isCut: true };
  const parts = [
    { words: SEARCH, detail: "orders" },
    { words: LIST, detail: null },
  ];
  const stepIn = (status: StreamToolStatus) =>
    toolRunView([tool("a", status, LIST, { asked, came, parts })], false)
      .steps[0];
  assert.deepEqual(stepIn("done")?.asked, asked);
  assert.deepEqual(stepIn("done")?.came, came);
  assert.deepEqual(stepIn("done")?.parts, [
    { label: "Searched the Admin API", detail: "orders" },
    { label: "Listed orders", detail: null },
  ]);
  assert.deepEqual(stepIn("running")?.parts, [
    { label: "Searching the Admin API…", detail: "orders" },
    { label: "Listing orders…", detail: null },
  ]);
});
