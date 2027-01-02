import assert from "node:assert/strict";
import { test } from "node:test";

import type { News, Row, Run, WordsTold } from "@frame/data/chat/chats.ts";
import { beginThread, putOlder, takeNews } from "@frame/data/chat/thread.ts";

import type { ChatLiveChange } from "../type/chat-live.types.ts";
import { makeEar } from "./chat-heard.util.ts";

const AT = new Date("2027-01-01T10:00:00Z");

function run(id: string, change: Partial<Run> = {}): Run {
  return {
    id,
    attempt: 1,
    messageId: `message-of-${id}`,
    state: "working",
    endCode: null,
    endAt: null,
    ...change,
  };
}

/** One change in the words of this test. */
function wordsOf(change: ChatLiveChange): string {
  switch (change.kind) {
    case "said":
      return `said ${change.origin} ${change.line.entryId}: ${change.line.text}`;
    case "answered": {
      const { line } = change;
      if (line.kind === "tool")
        return `${line.entryId} ${line.toolId} ${line.status}: ${line.words.running}`;
      const how = line.isGrowing ? " grows" : line.trouble ? " trouble" : "";
      return `${line.entryId}${how}: ${line.text}`;
    }
    case "resolved":
      return `resolved ${change.toolId}${change.failed ? " failed" : ""}`;
    case "withdrawn":
      return `withdrawn ${change.entryId}`;
    case "ended":
      return `ended ${change.ending}`;
  }
}

/** A conversation that is heard from its first message on. Each way to tell it something gives what that says. */
function listen() {
  const ear = makeEar();
  let state = putOlder(beginThread("thread-1"), [], true);
  let place = 0;

  function hear(news: News): string[] {
    const before = state;
    state = takeNews(before, news);
    return ear.hear(news, before, state).map(wordsOf);
  }

  function row(change: Partial<Row>, finishedPart = 0): string[] {
    place += 1;
    return hear({
      kind: "row",
      lastPlace: place,
      finishedPart,
      row: {
        id: `row-${String(place)}`,
        kind: "text",
        place,
        text: "",
        cut: false,
        tool: null,
        callId: null,
        failed: false,
        stopped: false,
        takenBack: false,
        byMemberId: null,
        runId: "run-1",
        runEnd: null,
        pictures: [],
        crash: null,
        at: AT,
        ...change,
      },
    });
  }

  return {
    ear,
    hear,
    row,
    person: (id: string, change: Partial<Row> = {}) =>
      row({ kind: "person", id, text: `Text of ${id}`, ...change }),
    words: (part: number, start: number, text: string, more = {}) => {
      const words: WordsTold = {
        runId: "run-1",
        attempt: 1,
        part,
        kind: "text",
        start,
        text,
        whole: false,
        tool: null,
        ...more,
      };
      return hear({ kind: "words", lastPlace: place, words });
    },
    standing: (working: Run | null, last: Run | null, lastPlace = place) =>
      hear({
        kind: "standing",
        lastPlace,
        thread: {
          id: "thread-1",
          title: "",
          state: "open",
          byMemberId: null,
          at: AT,
        },
        working,
        last,
        wait: "none",
        waiting: [],
        earlier: 0,
      }),
  };
}

test("a message is said once, at the press or when it gets its turn", () => {
  const { ear, hear, person, row } = listen();

  ear.sent("typed");
  assert.deepEqual(person("typed"), []);
  assert.deepEqual(person("waited"), ["said queued waited: Text of waited"]);
  // The engine tells it again, with how its run ended.
  assert.deepEqual(person("waited", { place: 2 }), []);
  assert.deepEqual(person("no-turn", { place: null }), []);
  assert.deepEqual(person("taken-back", { takenBack: true }), []);

  ear.sent("refused");
  assert.equal(ear.forget("refused"), true);
  assert.equal(ear.forget("refused"), false);
  assert.equal(ear.forget("never-said"), false);

  assert.deepEqual(row({ kind: "crash" }), []);
  assert.deepEqual(row({ kind: "unknown" }), []);
  assert.deepEqual(hear({ kind: "sign", lastPlace: 0 }), []);
  assert.deepEqual(hear({ kind: "unknown" }), []);
});

test("a growing text and its whole have one id, and a use of several calls has a line for each", () => {
  const { row, words, standing } = listen();
  standing(run("run-1"), null);

  assert.deepEqual(words(1, 0, "I will "), ["run-1.1 grows: I will "]);
  assert.deepEqual(words(1, 7, "look."), ["run-1.1 grows: I will look."]);
  assert.deepEqual(words(1, 7, "look."), []);
  assert.deepEqual(row({ text: "I will look." }, 1), ["run-1.1: I will look."]);
  assert.deepEqual(words(2, 9, "its beginning is missing"), []);
  assert.deepEqual(words(3, 0, "", { kind: "call", tool: "read_file" }), []);
  assert.deepEqual(row({ id: "whole", text: "Without a part." }), [
    "whole: Without a part.",
  ]);

  const calls = [{ call: "GetProduct" }, { call: "UpdateProduct" }];
  assert.deepEqual(
    row({
      id: "calls",
      kind: "call",
      tool: "engine",
      callId: "call-1",
      text: JSON.stringify({ do: "call", calls }),
    }),
    [
      "calls.1 call-1 running: Looking up a product",
      "calls.2 call-1 running: Updating a product",
    ],
  );
  const result = { kind: "result", callId: "call-1" } as const;
  assert.deepEqual(row(result), ["resolved call-1", "resolved call-1"]);
  assert.deepEqual(row(result), []);

  row({ kind: "call", tool: "read_file", callId: "call-2", text: "{}" });
  assert.deepEqual(row({ ...result, callId: "call-2", failed: true }), [
    "resolved call-2 failed",
  ]);
});

test("CPNL-0311 the end of one answer comes before the begin of the next, and half a text stays", () => {
  const { person, row, words, standing } = listen();
  const seenDone = run("run-0", { state: "done" });
  assert.deepEqual(standing(run("run-1"), seenDone), []);
  words(1, 0, "Half a te");

  // The next message, before the standing that gives it its turn.
  const second = { runId: "run-2" };
  assert.deepEqual(person("second", second), []);
  const failed = run("run-1", { state: "failed", endCode: "agent_run.failed" });
  assert.deepEqual(standing(run("run-2"), failed), [
    "run-1.1: Half a te",
    "run-1.end trouble: The assistant could not finish this reply.",
    "ended broken",
    "said queued second: Text of second",
  ]);

  const third = { runId: "run-3" };
  assert.deepEqual(words(1, 0, "Y", third), []);
  assert.deepEqual(row({ ...third, text: "Yes." }, 1), []);

  const done = run("run-2", { state: "done" });
  assert.deepEqual(standing(run("run-3"), done), [
    "ended complete",
    "run-3.1: Yes.",
  ]);
  // It was told before.
  assert.deepEqual(standing(run("run-3"), done), []);

  const stopped = run("run-3", {
    state: "stopped",
    endCode: "agent_run.stopped_by_person",
  });
  assert.deepEqual(standing(null, stopped), [
    "run-3.end: Stopped.",
    "ended stopped",
  ]);

  standing(run("run-4"), null);
  const putAside = run("run-4", {
    state: "stopped",
    endCode: "agent_run.chat_archived",
  });
  const [why, end] = standing(null, putAside);
  assert.match(why, /^run-4\.end trouble: The conversation was archived/);
  assert.equal(end, "ended stopped");
});

test("after a break an answer ends behind the rows that were missed", () => {
  const { person, row, words, standing } = listen();
  standing(run("run-1"), null);
  words(1, 0, "Half a te");

  // The whole text and the next message are at the places 1 and 2.
  const done = run("run-1", { state: "done" });
  assert.deepEqual(standing(run("run-2"), done, 2), []);
  assert.deepEqual(row({ text: "Half a text." }, 1), ["run-1.1: Half a text."]);
  assert.deepEqual(person("second", { runId: "run-2" }), [
    "ended complete",
    "said queued second: Text of second",
  ]);

  // Two answers were missed, and a third one is on its way: what is known of them does not wait for its end.
  standing(run("run-4"), run("run-3", { state: "done" }), 5);
  assert.deepEqual(row({ runId: "run-2", text: "Yes." }, 1), ["run-2.1: Yes."]);
});
