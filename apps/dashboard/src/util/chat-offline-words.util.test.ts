import assert from "node:assert/strict";
import { test } from "node:test";

import type { Row, Run } from "@frame/data/chat/chats.ts";
import { MONTH_USED_UP, monthUsedUp } from "@frame/data/chat/end-words.ts";
import { beginThread, type ThreadState } from "@frame/data/chat/thread.ts";

import { chatOfflineLine } from "./chat-offline-words.util.ts";

const NOTHING = beginThread("one");

const WORKING: Run = {
  id: "run-2",
  attempt: 1,
  messageId: null,
  state: "working",
  endCode: null,
  endAt: null,
};

const WAITING: Row = {
  id: "row-1",
  kind: "person",
  place: null,
  text: "Make the title larger",
  cut: false,
  tool: null,
  callId: null,
  failed: false,
  stopped: false,
  takenBack: false,
  byMemberId: null,
  runId: "run-2",
  runEnd: null,
  pictures: [],
  crash: null,
  at: new Date("2027-01-20T11:00:00Z"),
};

/** A conversation whose last run ended then because the month's work was used up. */
function usedUp(endAt: Date | null): ThreadState {
  return {
    ...NOTHING,
    last: {
      ...WORKING,
      id: "run-1",
      state: "failed",
      endCode: MONTH_USED_UP,
      endAt,
    },
  };
}

const USED_UP = usedUp(new Date("2027-01-20T10:00:00Z"));
const IN_FEBRUARY = monthUsedUp("February 1, 2027");

/** What is said on the day after that end, with what is given in the place of what is well. */
function lineWith(given: Partial<Parameters<typeof chatOfflineLine>[0]>) {
  return chatOfflineLine({
    connection: "following",
    faultCode: null,
    thread: NOTHING,
    monthRefused: null,
    now: new Date("2027-01-21T10:00:00Z"),
    ...given,
  });
}

test("CPNL-0224 one line at most is said, the missing right before the deleted conversation, that before the connection, and that before the month", () => {
  const all = { connection: "lost", thread: USED_UP } as const;
  assert.deepEqual(lineWith({ ...all, faultCode: "identity.denied" }), {
    words: "You don't have permission to use the assistant.",
    mayRetry: false,
  });
  assert.deepEqual(lineWith({ ...all, faultCode: "chat.not_found" }), {
    words: "This conversation was deleted.",
    mayRetry: false,
  });
  assert.deepEqual(lineWith(all), {
    words: "No connection — trying again.",
    mayRetry: true,
  });
  assert.deepEqual(
    lineWith({ ...all, thread: { ...USED_UP, working: WORKING } }),
    {
      words: "No connection — trying again. The assistant goes on working.",
      mayRetry: true,
    },
  );
  // A connection that was lost for a moment only is not spoken of.
  assert.deepEqual(lineWith({ ...all, connection: "waiting" }), {
    words: IN_FEBRUARY,
    mayRetry: false,
  });

  assert.equal(lineWith({ faultCode: "chat.broken" }), null);
  assert.equal(lineWith({ connection: "waiting" }), null);
  assert.equal(lineWith({}), null);
});

test("the line of a month that is used up is gone on the day it names, and as soon as the assistant works", () => {
  const last = new Date("2027-01-31T23:59:59Z");
  const next = new Date("2027-02-01T00:00:00Z");
  const said = { words: IN_FEBRUARY, mayRetry: false };
  assert.deepEqual(lineWith({ thread: USED_UP, now: last }), said);
  assert.equal(lineWith({ thread: USED_UP, now: next }), null);

  const working = { ...USED_UP, working: WORKING };
  const waiting = { ...USED_UP, waiting: [WAITING] };
  assert.equal(lineWith({ thread: working }), null);
  assert.equal(lineWith({ thread: waiting }), null);

  // Without the time of the end nobody knows the day, so the line names none and stays.
  assert.deepEqual(lineWith({ thread: usedUp(null), now: next }), {
    words: monthUsedUp(null),
    mayRetry: false,
  });

  const monthRefused = "The month is used up.";
  assert.deepEqual(lineWith({ monthRefused }), {
    words: monthRefused,
    mayRetry: false,
  });
  assert.equal(lineWith({ monthRefused, thread: working }), null);
  assert.equal(lineWith({ monthRefused, thread: waiting }), null);
});
