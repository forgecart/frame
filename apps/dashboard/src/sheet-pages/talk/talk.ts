import { createElement, useState } from "react";

import { randomUuid } from "@frame/ui/util/secure-context.util.ts";

import { useStreamStore } from "../../service/stream.service.ts";
import { NO_CHAT_CONTEXT } from "../../type/chat-context.types.ts";
import { SamplePage } from "../sample-page.ts";

const QUESTION = "How many pages do I have?";

/** What a press of `Write` adds to the text. */
const SENTENCE =
  "There are three pages in your shop, and each of them stands in the menu. ";

const LONG_TEXT = Array.from(
  { length: 60 },
  (_, index) => `Paragraph ${index + 1} of a long answer.`,
).join("\n\n");

const newText = () => ({ entryId: randomUuid(), text: "" });

function TalkButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return createElement(
    "button",
    { type: "button", className: "btn btn-sm", onClick },
    label,
  );
}

/** A page that asks and answers by itself: its lines go into the list of the opened pages, and no conversation is needed. */
export function Talk() {
  const stream = useStreamStore();
  /** The text that grows; `null` before the first one and after a whole one. */
  const [growing, setGrowing] = useState<ReturnType<typeof newText> | null>(
    null,
  );

  // Both arrive alike, for the column reads only the newest arrival of one press.
  function ask() {
    const { say, awaitAnswer } = stream.getState();
    const at = Date.now();
    const line = {
      entryId: randomUuid(),
      text: QUESTION,
      attachments: [],
      context: NO_CHAT_CONTEXT,
      at,
    };
    say(line, "end");
    awaitAnswer(at, "end");
  }

  function write() {
    const before = growing ?? newText();
    const grown = { ...before, text: before.text + SENTENCE };
    setGrowing(grown);
    stream
      .getState()
      .answer({ kind: "text", ...grown, isGrowing: true }, Date.now());
  }

  function finish() {
    if (growing === null) return;
    setGrowing(null);
    stream.getState().answer({ kind: "text", ...growing }, Date.now());
  }

  function answerAtLength() {
    const whole = { ...newText(), text: LONG_TEXT };
    stream.getState().answer({ kind: "text", ...whole }, Date.now());
  }

  // A text that still grows is taken away, so the next one begins anew.
  function endAnswers() {
    setGrowing(null);
    stream.getState().endAnswers();
  }

  return createElement(
    SamplePage,
    { title: "Talk", about: "Conversation" },
    createElement(
      "div",
      { className: "flex gap-2" },
      createElement(TalkButton, { label: "Ask", onClick: ask }),
      createElement(TalkButton, { label: "Write", onClick: write }),
      createElement(TalkButton, { label: "Whole", onClick: finish }),
      createElement(TalkButton, { label: "Long", onClick: answerAtLength }),
      createElement(TalkButton, { label: "Over", onClick: endAnswers }),
    ),
  );
}
