import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { NO_CHAT_CONTEXT } from "../type/chat-context.types.ts";
import { wordsOfCall } from "../util/stream/stream-tool-label.ts";
import { createErrandStore } from "./errand.service.ts";
import { createStreamStore } from "./stream.service.ts";

const FIRST = "Let me check what I can do for you…";
const MUG_DONE = "✓ The mug costs €12 now.";

/** A window with one page, and a person who asks the assistant something there. */
function openWindow(t: TestContext, { isInColumn = false } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const streamStore = createStreamStore();
  const stream = streamStore.getState;
  stream().arm("shop");
  stream().land({
    verdict: { kind: "append" },
    url: "/dashboard",
    facts: { hasPage: true, frame: "turn", family: null, host: null },
    scope: "shop",
    wroteLocation: true,
  });
  const store = createErrandStore(streamStore);
  const errand = store.getState;
  errand().setInColumn(isInColumn);
  errand().setStreaming(true);
  t.after(() => errand().dispose());

  let questions = 0;
  let texts = 0;
  let written = "";

  function text(words: string, isGrowing: boolean): void {
    errand().answer(
      {
        kind: "text",
        entryId: `text-${String(texts)}`,
        text: words,
        ...(isGrowing && { isGrowing }),
      },
      2,
    );
  }

  return {
    store,
    stream,
    errand,
    /** A message is sent, or one that waited goes by itself. Gives its id. */
    asks(isTyped = true): string {
      questions += 1;
      const entryId = `said-${String(questions)}`;
      if (isTyped) errand().onSent();
      errand().begin(
        {
          entryId,
          text: "How are my sales?",
          attachments: [],
          context: NO_CHAT_CONTEXT,
          at: 1,
        },
        isTyped,
      );
      errand().awaitAnswer(1);
      return entryId;
    },
    /** More words of the text that is being written. */
    writes(words: string): void {
      written += words;
      text(written, true);
    },
    /** The text is whole. */
    hasWritten(whole = written): void {
      text(whole, false);
      written = "";
      texts += 1;
    },
    /** A tool was called and came back. */
    runs(tool: string): void {
      errand().answer(
        {
          kind: "tool",
          entryId: `${tool}-${String(questions)}`,
          toolId: tool,
          lane: null,
          status: "running",
          ...wordsOfCall(tool, null),
        },
        2,
      );
      errand().settleTool(tool, false);
    },
    ends: () => errand().end("complete"),
    wait: (ms: number) => t.mock.timers.tick(ms),
    kinds: () => errand().lines.map(({ kind }) => kind),
    /** The lines of the conversation in the list of the pages. */
    chatLines: () =>
      stream().entries.flatMap(({ turn }) =>
        turn.kind === "page" ? [] : [turn],
      ),
  };
}

test("CPNL-0300 a question opens with the first words of its answer, and behind a change only at the end", (t) => {
  const { errand, asks, writes, hasWritten, runs, ends, kinds } = openWindow(t);
  asks();
  assert.equal(errand().isShown, false);
  assert.deepEqual(errand().tab, { mark: "working", words: FIRST });
  assert.equal(errand().status, "The assistant is working on it.");

  const { tab } = errand();
  writes("You ");
  assert.equal(errand().isShown, true);
  assert.deepEqual(kinds(), ["said", "answer"]);
  assert.equal(errand().tab, tab);
  writes("have twelve orders.");
  assert.equal(errand().tab, tab);
  hasWritten();
  assert.deepEqual(errand().tab, { mark: "working", words: "Working on it…" });
  ends();
  assert.equal(errand().tab, null);
  assert.equal(errand().status, "The assistant answered.");

  asks();
  writes("\n");
  assert.equal(errand().isShown, false);
  writes("**");
  assert.equal(errand().isShown, false);
  writes("Two");
  assert.equal(errand().isShown, true);
  hasWritten("**Two** of them.");
  ends();

  asks();
  runs("read_file");
  assert.equal(errand().isShown, false);
  writes("You have ");
  assert.equal(errand().isShown, true);
  hasWritten();
  ends();

  asks();
  runs("edit_file");
  const step = errand().tab;
  assert.deepEqual(step, { mark: "working", words: "Changing a file…" });
  writes("The mug has two sizes.");
  assert.equal(errand().isShown, false);
  assert.equal(errand().tab, step);
  hasWritten();
  assert.equal(errand().tab?.words, "Putting it on your site…");
  assert.equal(errand().isShown, false);
  ends();
  assert.equal(errand().isShown, true);
  assert.deepEqual(kinds(), ["said", "answer"]);
});

test("CPNL-0306 in the column the question and the answer come once and stay, and a growing text moves the column once", (t) => {
  const { stream, errand, asks, writes, hasWritten, runs, ends, chatLines } =
    openWindow(t, { isInColumn: true });
  const textsOf = () =>
    chatLines().flatMap((turn) =>
      turn.kind === "answer"
        ? turn.lines.flatMap((line) => (line.kind === "text" ? [line] : []))
        : [],
    );
  const before = stream().arrival?.seq ?? 0;
  asks();
  assert.equal(chatLines().length, 0);

  writes("I will ");
  const { arrival } = stream();
  assert.equal(chatLines().length, 2);
  assert.equal(arrival?.kind, "end");
  assert.equal(arrival.seq, before + 1);

  writes("change ");
  writes("that.");
  assert.deepEqual(
    textsOf().map(({ text }) => text),
    ["I will change that."],
  );
  assert.equal(stream().arrival, arrival);

  hasWritten();
  assert.deepEqual(textsOf(), [
    { kind: "text", entryId: "text-0", text: "I will change that." },
  ]);

  runs("edit_file");
  writes(MUG_DONE);
  hasWritten();
  ends();
  assert.equal(chatLines().length, 2);
  assert.equal(errand().isShown, false);
  assert.equal(errand().status, "Done: The mug costs €12 now.");
});

test("a growing text tells the column of its answer once, also under a page that the reply opened", (t) => {
  const { stream, asks, writes, hasWritten, chatLines } = openWindow(t, {
    isInColumn: true,
  });
  asks();
  writes("Here ");
  hasWritten("Here they are.");
  stream().land({
    verdict: { kind: "append" },
    url: "/orders",
    facts: { hasPage: true, frame: "turn", family: null, host: null },
    scope: "shop",
    wroteLocation: true,
  });

  writes("You ");
  const { arrival } = stream();
  assert.equal(arrival?.kind, "reply");
  assert.equal(arrival.turnId, chatLines().at(-1)?.id);
  writes("have twelve.");
  assert.equal(stream().arrival, arrival);
  assert.equal(chatLines().length, 3);
});

test("CPNL-0307 a card that came by itself goes by itself, and one that the person used stays as they left it", (t) => {
  const { errand, asks, writes, hasWritten, runs, ends, wait } = openWindow(t);

  /** An answer that opened with its words, changes something after all and ends quietly. */
  function changesIt(touches: () => void): void {
    asks();
    writes("I will change that.");
    hasWritten();
    assert.equal(errand().isShown, true);
    touches();
    runs("edit_file");
    writes(MUG_DONE);
    hasWritten();
    assert.equal(errand().offered, false);
    ends();
  }

  changesIt(() => {});
  assert.equal(errand().isShown, false);
  wait(2000);
  assert.equal(errand().offered, true);

  changesIt(() => errand().keep());
  assert.equal(errand().isShown, true);
  assert.equal(errand().offered, false);

  changesIt(() => {
    errand().toggle();
    assert.equal(errand().isShown, false);
    errand().toggle();
  });
  assert.equal(errand().isShown, true);

  asks();
  writes("You have ");
  errand().fold();
  writes("twelve orders.");
  assert.equal(errand().isShown, false);
  hasWritten();
  ends();
  assert.equal(errand().isShown, false);
  assert.equal(errand().offered, true);
});

test("CPNL-0308 a message that had to wait opens at its end and not over the answer before it", (t) => {
  const { errand, asks, writes, hasWritten, ends, kinds } = openWindow(t);
  asks();
  writes("You have twelve orders.");
  hasWritten();
  ends();
  const { lines } = errand();
  assert.equal(lines.length, 2);

  asks(false);
  writes("Eleven of them ");
  assert.equal(errand().lines, lines);
  assert.equal(errand().isShown, true);

  hasWritten("Eleven of them are paid.");
  ends();
  assert.notEqual(errand().lines[0]?.id, lines[0]?.id);
  assert.deepEqual(kinds(), ["said", "answer"]);
  assert.equal(errand().isShown, true);
});

test("CPNL-0312 what was done is said in the box, or on the tab where something stands in the box, and goes after its time", (t) => {
  const { errand, asks, hasWritten, runs, ends, wait } = openWindow(t);
  const words = "The mug costs €12 now.";
  function changesIt(): void {
    runs("edit_file");
    hasWritten(MUG_DONE);
    ends();
  }

  asks();
  changesIt();
  assert.deepEqual(errand().tab, { mark: "done", words: "Done" });
  assert.deepEqual(errand().confirmation, { words });
  wait(1399);
  assert.equal(errand().tab?.words, "Done");
  wait(1);
  assert.equal(errand().tab, null);
  assert.deepEqual(errand().confirmation, { words });
  errand().letGo();
  assert.equal(errand().confirmation, null);

  errand().mindBox(() => true);
  asks();
  changesIt();
  assert.deepEqual(errand().tab, { mark: "done", words });
  assert.equal(errand().confirmation, null);
  wait(7999);
  assert.deepEqual(errand().tab, { mark: "done", words });
  wait(1);
  assert.equal(errand().tab, null);

  asks();
  changesIt();
  asks(false);
  wait(2999);
  assert.deepEqual(errand().tab, { mark: "done", words });
  wait(1);
  assert.deepEqual(errand().tab, { mark: "working", words: FIRST });

  errand().end("stopped");
  assert.deepEqual(errand().tab, { mark: "stopped", words: "Stopped" });
  assert.equal(errand().status, "Stopped.");
  wait(1399);
  assert.equal(errand().tab?.words, "Stopped");
  wait(1);
  assert.equal(errand().tab, null);

  const entryId = asks();
  errand().withdraw(entryId);
  errand().settleAnswers();
  assert.equal(errand().tab, null);
  assert.equal(errand().offered, false);
});

test("the end of a reply that went out of hearing says nothing, and one that was left leaves nothing behind", (t) => {
  const { errand, asks, writes, hasWritten, ends } = openWindow(t);
  asks();
  const { status } = errand();
  errand().setOffline();
  ends();
  assert.equal(errand().status, status);
  assert.equal(errand().tab, null);

  asks();
  errand().setOffline();
  writes("You ");
  hasWritten("You have twelve orders.");
  ends();
  assert.equal(errand().status, "The assistant answered.");

  asks();
  writes("You ");
  errand().end("left");
  const { tab, confirmation, lines, isShown, offered } = errand();
  assert.deepEqual(
    { tab, confirmation, lines, isShown, offered },
    {
      tab: null,
      confirmation: null,
      lines: [],
      isShown: false,
      offered: false,
    },
  );
  assert.equal(errand().status, "");
});

test("the card goes when the column comes into view, and a store that is disposed hears and changes nothing more", (t) => {
  const { store, stream, errand, asks, writes, hasWritten, runs, ends, wait } =
    openWindow(t);
  asks();
  writes("You have twelve orders.");
  errand().setInColumn(false);
  assert.equal(errand().isShown, true);
  errand().setInColumn(true);
  assert.equal(errand().isShown, false);
  errand().setInColumn(false);
  assert.equal(errand().isShown, false);

  errand().show();
  assert.equal(errand().isShown, true);
  hasWritten();
  runs("edit_file");
  hasWritten(MUG_DONE);
  ends();
  errand().dispose();
  const last = store.getState();
  stream().disarm();
  wait(10_000);
  assert.equal(store.getState(), last);
});
