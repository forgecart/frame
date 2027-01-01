import assert from "node:assert/strict";
import { test } from "node:test";

import { callsOf, NOT_KNOWN } from "./calls.ts";
import type { News, Row, Run } from "./chats.ts";
import { beginThread, putOlder, takeNews, type ThreadState } from "./thread.ts";

const AT = new Date("2027-01-01T10:00:00Z");

function row(place: number, change: Partial<Row>): Row {
  return {
    id: `row-${place}`,
    kind: "call",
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
  };
}

function works(state: Run["state"] | null): News {
  const working: Run | null =
    state === null
      ? null
      : {
          id: "run-1",
          attempt: 1,
          messageId: null,
          state,
          endCode: null,
          endAt: null,
        };
  return {
    kind: "standing",
    lastPlace: 0,
    thread: {
      id: "thread-1",
      title: "",
      state: "open",
      byMemberId: null,
      at: AT,
    },
    working,
    last: null,
    wait: "none",
    waiting: [],
    earlier: 0,
    anewAfter: 0,
  };
}

function told(result: Row): News {
  return { kind: "row", lastPlace: 0, row: result, finishedPart: 0 };
}

function conversation(...rows: readonly Row[]): ThreadState {
  const state = takeNews(beginThread("thread-1"), works("working"));
  return putOlder(state, rows, true);
}

function standsOf(state: ThreadState): [string, string, string | null][] {
  return [...callsOf(state)].map(([id, { how, result }]) => [
    id,
    how,
    result?.id ?? null,
  ]);
}

test("CPNL-0010 a result belongs to the earliest open call with its id in the same run", () => {
  const state = conversation(
    row(1, { callId: "a", runId: "run-0" }),
    row(2, { callId: "a" }),
    row(3, { callId: "a" }),
    row(4, { callId: "b" }),
    row(5, { kind: "result", callId: "b", failed: true, text: "No." }),
    row(6, { kind: "result", callId: "a" }),
  );
  assert.deepEqual(standsOf(state), [
    ["row-1", "unfinished", null],
    ["row-2", "done", "row-6"],
    ["row-3", "running", null],
    ["row-4", "failed", "row-5"],
  ]);
  assert.equal(callsOf(state).get("row-2")?.result, state.rows[5]);

  // The next result goes to the call that is still open.
  const both = takeNews(
    state,
    told(row(7, { kind: "result", callId: "a", failed: true })),
  );
  assert.deepEqual(standsOf(both).slice(1, 3), [
    ["row-2", "done", "row-6"],
    ["row-3", "failed", "row-7"],
  ]);
});

test("CPNL-0011 a result without its call changes no other one, and finds its own when the older rows are there", () => {
  const calls = [row(11, { callId: "a" }), row(12, { callId: null })];
  const before = putOlder(conversation(), calls, false);
  const open = [
    ["row-11", "running", null],
    ["row-12", "running", null],
  ];
  assert.deepEqual(standsOf(before), open);

  const after = [
    row(13, { kind: "result", callId: "z" }),
    row(14, { kind: "result", callId: null }),
  ].reduce((state, result) => takeNews(state, told(result)), before);
  assert.deepEqual(standsOf(after), open);

  const older = putOlder(after, [row(10, { callId: "z" })], true);
  assert.deepEqual(standsOf(older), [["row-10", "done", "row-13"], ...open]);

  // A call that comes behind a result is not the one it answers.
  const later = takeNews(after, told(row(15, { callId: "z" })));
  assert.deepEqual(standsOf(later), [...open, ["row-15", "running", null]]);
});

test("CPNL-0012 a call without a result runs only while its run works, and a late result still makes it done", () => {
  const working = conversation(row(1, { callId: "a" }));
  assert.deepEqual(standsOf(working), [["row-1", "running", null]]);
  const stopping = takeNews(working, works("stopping"));
  assert.deepEqual(standsOf(stopping), [["row-1", "running", null]]);
  // Of a state that this page does not know nobody can say that it runs.
  const unclear = takeNews(stopping, works("unknown"));
  assert.deepEqual(standsOf(unclear), [["row-1", "unfinished", null]]);
  const ended = takeNews(stopping, works(null));
  assert.deepEqual(standsOf(ended), [["row-1", "unfinished", null]]);

  const result = row(2, { kind: "result", callId: "a" });
  assert.equal(NOT_KNOWN, "It is not known whether this ran.");
  const notKnown = told({ ...result, failed: true, text: NOT_KNOWN });
  for (const state of [working, ended])
    assert.deepEqual(standsOf(takeNews(state, notKnown)), [
      ["row-1", "unfinished", "row-2"],
    ]);
  // Only exactly this text says so, and only in a result that failed.
  const longer = told({ ...result, failed: true, text: `${NOT_KNOWN} ` });
  assert.deepEqual(standsOf(takeNews(ended, longer)), [
    ["row-1", "failed", "row-2"],
  ]);
  const said = told({ ...result, text: NOT_KNOWN });
  assert.deepEqual(standsOf(takeNews(ended, said)), [
    ["row-1", "done", "row-2"],
  ]);

  assert.deepEqual(standsOf(takeNews(ended, told(result))), [
    ["row-1", "done", "row-2"],
  ]);
});
