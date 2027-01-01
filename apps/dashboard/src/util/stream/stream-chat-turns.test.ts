import assert from "node:assert/strict";
import { test } from "node:test";

import { NO_CHAT_CONTEXT } from "../../type/chat-context.types.ts";
import type {
  StreamAnswerLine,
  StreamAnswerTurn,
  StreamState,
  StreamToolLine,
} from "../../type/stream/stream.types.ts";
import {
  appendSaid,
  endAnswers,
  openAnswer,
  settleAnswers,
  settleTool,
  writeAnswer,
} from "./stream-chat-turns.ts";
import { appendPage, EMPTY_STREAM } from "./stream-turns.ts";

function text(entryId: string, words: string): StreamAnswerLine {
  return { kind: "text", entryId, text: words };
}

/** A tool the answer just called, in flight. */
function called(entryId: string, toolId: string): StreamToolLine {
  return {
    kind: "tool",
    entryId,
    toolId,
    lane: null,
    words: {
      running: "Reading the orders",
      done: "Read the orders",
      failed: "Could not read the orders",
      unfinished: "Did not finish",
      icon: "lucide--database",
    },
    detail: null,
    status: "running",
  };
}

/** A running stream the merchant just spoke in, the reply on its way. */
function asked(): StreamState {
  const said = appendSaid(
    { ...EMPTY_STREAM, stream: "s" },
    {
      entryId: "u1",
      text: "hi",
      attachments: [],
      context: NO_CHAT_CONTEXT,
      at: 1,
    },
  );
  return openAnswer(said, 2);
}

function written(...lines: readonly StreamAnswerLine[]): StreamState {
  return lines.reduce((state, line) => writeAnswer(state, line, 3), asked());
}

/** An answer called a tool, and the page it opened stands below it. */
function withPageBelow(): StreamState {
  return appendPage(written(called("e1", "call-1")), "/orders", {
    family: null,
    host: null,
  });
}

function answers(state: StreamState): readonly StreamAnswerTurn[] {
  return state.turns.filter(
    (turn): turn is StreamAnswerTurn => turn.kind === "answer",
  );
}

/** Each answer as its lines' standing, in order: `text` for words, a tool's status for a call. */
function standing(state: StreamState): readonly (readonly string[])[] {
  return answers(state).map((answer) =>
    answer.lines.map((line) => (line.kind === "tool" ? line.status : "text")),
  );
}

test("DFRM-0016 a result marks the call it names as done", () => {
  const state = written(called("e1", "call-1"));

  assert.deepEqual(standing(settleTool(state, "call-1", false)), [["done"]]);
});

test("DFRM-0015 a result that is a fault marks its call as failed", () => {
  const state = written(called("e1", "call-1"));

  assert.deepEqual(standing(settleTool(state, "call-1", true)), [["failed"]]);
});

test("DFRM-0014 a result settles its own line; the answer stays open and every other turn is the same object", () => {
  const words = text("e1", "Let me look.");
  const other = called("e3", "call-2");
  const before = written(words, called("e2", "call-1"), other);

  const settled = settleTool(before, "call-1", false);

  assert.deepEqual(standing(settled), [["text", "done", "running"]]);
  assert.equal(answers(settled)[0]?.pending, true);
  assert.equal(answers(settled)[0]?.lines[0], words);
  assert.equal(answers(settled)[0]?.lines[2], other);
  assert.equal(settled.turns[0], before.turns[0]);
});

test("DFRM-0012 when one id was called twice, a result settles the earlier call alone", () => {
  const twice = written(
    called("e1", "SearchAdminApi"),
    called("e2", "SearchAdminApi"),
  );

  const first = settleTool(twice, "SearchAdminApi", false);
  const second = settleTool(first, "SearchAdminApi", true);

  assert.deepEqual(standing(first), [["done", "running"]]);
  assert.deepEqual(standing(second), [["done", "failed"]]);
});

test("DFRM-0013 a result nobody waits for gives back the very same state", () => {
  const state = written(called("e1", "call-1"));
  const settled = settleTool(state, "call-1", false);

  assert.equal(settleTool(state, "nobody", false), state);
  assert.equal(settleTool(settled, "call-1", true), settled);
});

test("DFRM-0017 a call is settled also when the page it opened stands below its answer by now", () => {
  const under = writeAnswer(withPageBelow(), text("e2", "Here they are."), 4);

  assert.deepEqual(standing(settleTool(under, "call-1", false)), [
    ["done"],
    ["text"],
  ]);
});

test("DFRM-0010 the answer that is being written ends, and its open tool reads as unfinished", () => {
  const state = written(called("e1", "call-1"), called("e2", "call-2"));

  const ended = endAnswers(settleTool(state, "call-1", false));

  assert.deepEqual(standing(ended), [["done", "unfinished"]]);
  assert.equal(answers(ended)[0]?.pending, false);
});

test("DFRM-0008 a tool that never came back reads as unfinished in each answer, not in the last alone", () => {
  const under = writeAnswer(withPageBelow(), called("e2", "call-2"), 4);

  assert.deepEqual(standing(endAnswers(under)), [
    ["unfinished"],
    ["unfinished"],
  ]);
});

test("DFRM-0009 an answer without a line goes when the reply ends", () => {
  assert.deepEqual(answers(endAnswers(asked())), []);
});

test("DFRM-0007 ending an answer that has ended already gives back the very same state", () => {
  const ended = endAnswers(written(called("e1", "call-1")));

  assert.equal(endAnswers(ended), ended);
});

test("DFRM-0011 a result that comes after the end changes nothing", () => {
  const ended = endAnswers(written(called("e1", "call-1")));

  assert.equal(settleTool(ended, "call-1", false), ended);
});

test("a growing text is replaced by its whole, and does not stay in an answer that is closed", () => {
  const growing = (words: string): StreamAnswerLine => ({
    kind: "text",
    entryId: "e2",
    text: words,
    isGrowing: true,
  });
  const look = called("e1", "call-1");
  const whole = text("e2", "You have twelve orders.");

  const longer = written(look, growing("You "), growing("You have twelve "));
  assert.deepEqual(answers(longer)[0]?.lines, [
    look,
    growing("You have twelve "),
  ]);
  const ready = writeAnswer(longer, whole, 4);
  assert.deepEqual(answers(ready)[0]?.lines, [look, whole]);
  assert.equal(writeAnswer(ready, whole, 5), ready);
  assert.equal(writeAnswer(ready, growing("You "), 5), ready);

  const closed = settleAnswers(longer);
  assert.deepEqual(answers(closed)[0]?.lines, [look]);
  assert.equal(answers(closed)[0]?.pending, false);
  assert.deepEqual(answers(settleAnswers(ready))[0]?.lines, [look, whole]);
  assert.deepEqual(answers(settleAnswers(written(growing("You ")))), []);
});
