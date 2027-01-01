import assert from "node:assert/strict";
import { test } from "node:test";

import type { News, Row, Run, WordsTold } from "./chats.ts";
import {
  beginThread,
  keepNewest,
  placeOf,
  putOlder,
  takeNews,
  type ThreadState,
} from "./thread.ts";

const AT = new Date("2027-01-01T10:00:00Z");
const PICTURES = [
  { id: "picture-1", kind: "image/png", bytes: 1200 },
  { id: "picture-2", kind: "image/jpeg", bytes: 3400 },
];

type Standing = Extract<News, { kind: "standing" }>;

function row(place: number | null, change: Partial<Row> = {}): Row {
  return {
    id: `row-${place}`,
    kind: "text",
    place,
    text: `Row ${place}`,
    cut: false,
    tool: null,
    callId: null,
    failed: false,
    stopped: false,
    takenBack: false,
    byMemberId: null,
    runId: null,
    runEnd: null,
    pictures: [],
    crash: null,
    at: AT,
    ...change,
  };
}

/** The rows of these places, the newest first, as the list gives them. */
function rowsOf(from: number, to: number): Row[] {
  return Array.from({ length: to - from + 1 }, (_, at) => row(to - at));
}

function run(change: Partial<Run> = {}): Run {
  return {
    id: "run-1",
    attempt: 1,
    messageId: null,
    state: "working",
    endCode: null,
    endAt: null,
    ...change,
  };
}

function standing(change: Partial<Standing> = {}): Standing {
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
    working: null,
    last: null,
    wait: "none",
    waiting: [],
    earlier: 0,
    anewAfter: 0,
    ...change,
  };
}

function told(of: Row, finishedPart = 0): News {
  return { kind: "row", lastPlace: of.place ?? 0, row: of, finishedPart };
}

function piece(change: Partial<WordsTold>): News {
  const words: WordsTold = {
    runId: "run-1",
    attempt: 1,
    part: 1,
    kind: "text",
    start: 0,
    text: "",
    whole: false,
    tool: null,
    ...change,
  };
  return { kind: "words", lastPlace: 0, words };
}

function after(...news: readonly News[]): ThreadState {
  return news.reduce(takeNews, beginThread("thread-1"));
}

function placesOf(state: ThreadState): (number | null)[] {
  return state.rows.map((each) => each.place);
}

function numbers(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, at) => from + at);
}

test("CPNL-0001 what a person and the assistant wrote stands letter by letter, and a row of a kind that is not known stays as unknown", () => {
  const rows = [
    row(1, { kind: "person", text: "  Make it blue\n\nplease " }),
    row(2, { text: "**Done.** <b>It</b> is blue.\n" }),
    row(3, { kind: "unknown", text: "" }),
  ];
  const byNews = after(...rows.map((each) => told(each)));
  const byList = putOlder(after(), rows, true);
  for (const state of [byNews, byList]) {
    assert.equal(state.rows[0].text, "  Make it blue\n\nplease ");
    assert.equal(state.rows[1].text, "**Done.** <b>It</b> is blue.\n");
    assert.equal(state.rows[2].kind, "unknown");
    assert.deepEqual(state.rows, rows);
  }
});

test("CPNL-0002 rows of the list and of the news stand by their place and once, and the place to come back with is the highest", () => {
  const begun = after(standing({ lastPlace: 12 }));
  const newest = row(13, { text: "The newer form" });
  const heard = takeNews(begun, told(newest));
  assert.equal(begun.place, 12);
  assert.equal(placeOf(begun), null);
  assert.equal(placeOf(heard), null);

  const list = [row(12), row(10), row(11), row(13, { text: "The older form" })];
  const read = putOlder(heard, list, false);
  assert.deepEqual(placesOf(read), [10, 11, 12, 13]);
  assert.equal(read.rows[3], newest);
  assert.equal(read.isRead, true);
  assert.equal(read.hasOlder, true);
  assert.equal(placeOf(read), 13);
  // One that comes twice in the list stands once, too.
  const twice = putOlder(begun, [...list, ...list], false);
  assert.deepEqual(placesOf(twice), [10, 11, 12, 13]);

  assert.equal(placeOf(putOlder(begun, list.slice(0, 3), false)), 12);
  // A new row takes the place on, and one with a lower place does not take it back.
  assert.equal(placeOf(takeNews(read, told(row(14)))), 14);
  assert.equal(placeOf(takeNews(read, told(row(11, { cut: true })))), 13);
  // Once rows are in, a standing does not say what the page has.
  assert.equal(placeOf(takeNews(read, standing({ lastPlace: 20 }))), 13);

  const empty = putOlder(after(standing()), [], true);
  assert.equal(placeOf(empty), 0);
  assert.equal(empty.hasOlder, false);
});

test("CPNL-0003 a message that waited stands in the conversation once, and its newer form takes its place", () => {
  const message = row(null, {
    id: "message-1",
    kind: "person",
    pictures: PICTURES,
  });
  const waits = putOlder(
    after(standing({ lastPlace: 12, wait: "workspace", waiting: [message] })),
    // The list has it as well, and there it waits, too.
    [message, row(12)],
    false,
  );
  assert.deepEqual(waits.waiting, [message]);
  assert.deepEqual(placesOf(waits), [12]);
  assert.equal(takeNews(waits, told(message)), waits);

  const placed = { ...message, place: 13 };
  const ended: Row = { ...placed, runEnd: { state: "done", code: null } };
  const takenBack: Row = { ...ended, takenBack: true };
  let state = waits;
  for (const form of [placed, ended, takenBack]) {
    state = takeNews(state, told(form));
    assert.deepEqual(state.waiting, []);
    assert.deepEqual(placesOf(state), [12, 13]);
    assert.equal(state.rows[1], form);
    assert.deepEqual(state.rows[1].pictures, PICTURES);
  }

  // It can also come with its place from the list.
  const listed = putOlder(waits, [placed], false);
  assert.deepEqual(listed.waiting, []);
  assert.deepEqual(listed.rows.at(-1), placed);
});

test("CPNL-0004 a standing says the title, what waits and for what, and takes the place of the one before", () => {
  const first = row(null, { id: "message-1", kind: "person" });
  const second = row(null, { id: "message-2", kind: "person" });
  const { thread } = standing();
  const titled = { ...thread, title: "Make it blue" };
  const standings = [
    standing({
      waiting: [first, second],
      wait: "other-run",
      earlier: 2,
      working: run(),
    }),
    standing({
      thread: titled,
      waiting: [second],
      wait: "workspace",
      last: run({ state: "done", endAt: AT }),
      anewAfter: 4,
    }),
    standing({ thread: titled }),
  ];
  let state = after();
  for (const news of standings) {
    state = takeNews(state, news);
    assert.deepEqual(state, {
      ...beginThread("thread-1"),
      thread: news.thread,
      waiting: news.waiting,
      wait: news.wait,
      earlier: news.earlier,
      working: news.working,
      last: news.last,
      anewAfter: news.anewAfter,
    });
  }
});

test("CPNL-0008 the newest 200 rows are kept, and the older ones come back when they are read", () => {
  const all = putOlder(after(), rowsOf(1, 230), true);
  assert.equal(keepNewest(all, 230), all);
  const kept = keepNewest(all, 200);
  assert.deepEqual(placesOf(kept), numbers(31, 230));
  assert.equal(kept.hasOlder, true);
  assert.equal(placeOf(kept), 230);
  assert.equal(keepNewest(kept, 200), kept);

  const back = putOlder(kept, rowsOf(1, 30), true);
  assert.deepEqual(placesOf(back), numbers(1, 230));
  assert.equal(back.hasOlder, false);
});

test("CPNL-0009 news that changes nothing gives the very same object back", () => {
  const stands = standing({
    lastPlace: 2,
    working: run(),
    last: run({ id: "run-0", state: "done", endAt: AT }),
    wait: "other-run",
    waiting: [row(null, { id: "message-1", pictures: PICTURES })],
    earlier: 1,
  });
  const state = putOlder(
    after(stands, piece({ text: "I made the" })),
    rowsOf(1, 2),
    true,
  );
  assert.equal(state.rows.length, 2);
  assert.equal(state.waiting.length, 1);
  assert.equal(state.writing[0].text, "I made the");

  const nothingNew: News[] = [
    { kind: "sign", lastPlace: 2 },
    { kind: "unknown" },
    told(structuredClone(state.rows[0])),
    piece({ start: 11, text: "title" }),
    structuredClone(stands),
  ];
  for (const news of nothingNew) assert.equal(takeNews(state, news), state);
  assert.equal(putOlder(state, rowsOf(1, 2), true), state);

  const stopping = takeNews(
    state,
    structuredClone({ ...stands, working: run({ state: "stopping" }) }),
  );
  assert.notEqual(stopping, state);
  assert.equal(stopping.working?.state, "stopping");
  assert.equal(stopping.rows, state.rows);
  assert.equal(stopping.waiting, state.waiting);
  assert.equal(stopping.thread, state.thread);
  assert.equal(stopping.writing, state.writing);

  // Another time alone is something new.
  const later = { ...stands.thread, at: new Date(AT.getTime() + 1) };
  const moved = takeNews(state, { ...stands, thread: later });
  assert.equal(moved.thread, later);
  // So is a row that takes the place of its words, and the end of the run.
  const finished = takeNews(state, told(row(3), 1));
  assert.deepEqual(finished.writing, []);
  assert.deepEqual(takeNews(state, standing()).writing, []);
});

test("a row that comes again does not stand alone in front of rows that were not read", () => {
  const message = row(3, { kind: "person" });
  const begun = after(standing({ lastPlace: 300 }), told(message));
  assert.deepEqual(placesOf(begun), [3]);
  // Without a row nothing says where the gap is.
  assert.deepEqual(placesOf(putOlder(begun, [], false)), [3]);

  const read = putOlder(begun, rowsOf(251, 300), false);
  assert.deepEqual(placesOf(read), numbers(251, 300));
  assert.equal(takeNews(read, told(message)), read);

  // The rest of such news counts.
  const writes = takeNews(read, piece({ text: "I made" }));
  const waits = { ...writes, waiting: [{ ...message, place: null }] };
  const heard = takeNews(waits, told(message, 1));
  assert.equal(heard.rows, read.rows);
  assert.deepEqual(heard.waiting, []);
  assert.deepEqual(heard.writing, []);

  const all = putOlder(read, rowsOf(1, 250), true);
  assert.deepEqual(placesOf(all), numbers(1, 300));

  // Where no older row is left there is no gap.
  const short = putOlder(after(), rowsOf(4, 6), true);
  assert.deepEqual(placesOf(takeNews(short, told(message))), [3, 4, 5, 6]);
});
