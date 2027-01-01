import assert from "node:assert/strict";
import { test } from "node:test";

import type { Run, WordsTold } from "./chats.ts";
import {
  finishParts,
  joinWords,
  standingParts,
  type PartInWriting,
} from "./words.ts";

const TEXT = "I made the title larger. 😀 Anything else?";

function piece(words: Partial<WordsTold>): WordsTold {
  return {
    runId: "run-1",
    attempt: 1,
    part: 1,
    kind: "text",
    start: 0,
    text: "",
    whole: false,
    tool: null,
    ...words,
  };
}

function cut(start: number, end: number): WordsTold {
  return piece({ start, text: TEXT.slice(start, end) });
}

function run(change: Partial<Run>): Run {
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

function join(...pieces: readonly WordsTold[]): readonly PartInWriting[] {
  return pieces.reduce<readonly PartInWriting[]>(joinWords, []);
}

function ordersOf<T>(items: readonly T[]): T[][] {
  if (items.length === 0) return [[]];
  return items.flatMap((item, at) =>
    ordersOf(items.toSpliced(at, 1)).map((rest) => [item, ...rest]),
  );
}

test("CPNL-0005 the pieces of a text give the same text in every order, and one that begins behind its end is passed over", () => {
  assert.equal(TEXT.length, 42);
  const orders = ordersOf([cut(0, 12), cut(8, 20), cut(20, 30), cut(20, 30)]);
  assert.equal(orders.length, 24);
  for (const order of orders) {
    let writing: readonly PartInWriting[] = [];
    for (const words of order) {
      writing = joinWords(writing, words);
      assert.equal(writing.length, 1);
      assert.ok(TEXT.startsWith(writing[0].text));
    }
    writing = joinWords(writing, piece({ text: TEXT, whole: true }));
    assert.equal(writing.length, 1);
    assert.equal(writing[0].text, TEXT);
    assert.equal(writing[0].gap, false);
  }
  // In their own order the pieces alone bring every letter they have.
  assert.equal(
    join(cut(0, 12), cut(8, 20), cut(20, 30), cut(20, 30))[0].text,
    TEXT.slice(0, 30),
  );

  const six = join(piece({ text: "abcdef" }));
  assert.equal(joinWords(six, piece({ start: 7, text: "h" })), six);
  const eight = joinWords(six, piece({ start: 3, text: "DEFGH" }));
  assert.equal(eight[0].text, "abcDEFGH");
  // A shorter piece that comes late takes no letter away.
  assert.equal(joinWords(eight, piece({ text: "abc" })), eight);
  assert.equal(joinWords(eight, piece({ text: "abc", whole: true })), eight);
  assert.equal(
    joinWords(eight, piece({ text: "abcDEFGH", whole: true })),
    eight,
  );

  const face = join(piece({ text: "😀" }), piece({ start: 2, text: "!" }));
  assert.equal(face[0].text, "😀!");

  const late = join(piece({ start: 4, text: "ef" }));
  assert.equal(late[0].text, "");
  assert.equal(late[0].gap, true);
  assert.equal(joinWords(late, piece({ start: 5, text: "fg" })), late);
  // Its beginning or its whole text opens it.
  for (const whole of [false, true]) {
    const open = joinWords(late, piece({ text: "abcdef", whole }));
    assert.equal(open[0].text, "abcdef");
    assert.equal(open[0].gap, false);
  }
});

test("CPNL-0006 a part that is finished takes its words and those of the parts before it away", () => {
  const writing = join(
    piece({ part: 3, text: "three" }),
    piece({ part: 1, text: "one" }),
    piece({ part: 2, text: "two" }),
  );
  assert.deepEqual(
    writing.map((each) => [each.part, each.text]),
    [
      [1, "one"],
      [2, "two"],
      [3, "three"],
    ],
  );

  const longer = joinWords(writing, piece({ part: 2, start: 3, text: "!" }));
  assert.equal(longer[1].text, "two!");
  assert.equal(longer[0], writing[0]);
  assert.equal(longer[2], writing[2]);

  const left = finishParts(writing, 2);
  assert.equal(left.length, 1);
  assert.equal(left[0], writing[2]);
  assert.equal(finishParts(writing, 0), writing);
});

test("CPNL-0007 half a text goes with its run and its try, and the words of another one begin anew", () => {
  const writing = join(piece({ text: "one" }), piece({ part: 2, text: "two" }));
  assert.deepEqual(standingParts(writing, null), []);
  assert.deepEqual(standingParts(writing, run({ id: "run-2" })), []);
  assert.deepEqual(standingParts(writing, run({ attempt: 2 })), []);
  assert.equal(standingParts(writing, run({})), writing);
  // The words of a new try can come before the news of it.
  const newer = join(piece({ attempt: 2, text: "c" }));
  assert.equal(standingParts(newer, run({})), newer);

  for (const other of [{ attempt: 2 }, { runId: "run-2" }]) {
    const anew = joinWords(writing, piece({ ...other, start: 2, text: "c" }));
    assert.deepEqual(anew, [
      {
        runId: "run-1",
        attempt: 1,
        part: 1,
        kind: "text",
        text: "",
        gap: true,
        tool: null,
        ...other,
      },
    ]);
  }
});

test("a tool that is being called is named and has no text", () => {
  const call = piece({ kind: "call", tool: "edit_file" });
  const writing = join(call);
  assert.equal(writing.length, 1);
  assert.equal(writing[0].kind, "call");
  assert.equal(writing[0].tool, "edit_file");
  assert.equal(writing[0].text, "");
  assert.equal(writing[0].gap, false);
  assert.equal(joinWords(writing, call), writing);
});
