import { createElement, useState } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { NO_CHAT_CONTEXT } from "../../../type/chat-context.types.ts";
import type {
  StreamAnswerLine,
  StreamAnswerTurn,
  StreamSaidTurn,
  StreamTextLine,
  StreamToolLine,
} from "../../../type/stream/stream.types.ts";
import type { ToolWords } from "../../../util/stream/stream-tool-label.ts";
import { StreamChatLine } from "./stream-chat-line.tsx";

const MINUTE_MS = 60_000;

/** When the message was sent and the answer began. */
const AT = Date.parse("2026-06-01T12:00:00Z");

/** Without an e-mail address, or the picture would be asked for elsewhere. */
const PERSON = { name: "Mira Sample", email: null };

const READ: ToolWords = {
  running: "Reading the Home page",
  done: "Read the Home page",
  failed: "Could not read the Home page",
  unfinished: "Did not finish reading the Home page",
  icon: "lucide--file-text",
};

const CHANGE: ToolWords = {
  running: "Changing the hero section",
  done: "Changed the hero section",
  failed: "Could not change the hero section",
  unfinished: "Did not finish changing the hero section",
  icon: "lucide--pencil",
};

const textOf = (entryId: string, text: string): StreamTextLine => ({
  kind: "text",
  entryId,
  text,
});

/** A tool that came back. */
const toolOf = (entryId: string, words: ToolWords): StreamToolLine => ({
  kind: "tool",
  entryId,
  toolId: `call-${entryId}`,
  lane: null,
  words,
  detail: null,
  status: "done",
});

const message: StreamSaidTurn = {
  kind: "said",
  id: "said",
  entryId: "said",
  text: "Make **this** <b>larger</b>\nand the button blue, please.",
  attachments: [],
  context: NO_CHAT_CONTEXT,
  at: AT,
  handoff: null,
};

const answerOf = (
  lines: readonly StreamAnswerLine[],
  pending: boolean,
): StreamAnswerTurn => ({
  kind: "answer",
  id: "answer",
  lines,
  at: AT,
  pending,
});

const answer = answerOf(
  [
    textOf(
      "plan",
      "I change **two things** on the page:\n\n- the title is larger\n- the button is **blue**",
    ),
    toolOf("read", READ),
    toolOf("change", CHANGE),
    textOf("end", "Both are done. Nobody sees them before you publish."),
  ],
  false,
);

/** The message and the answer below it, each with the room that the column gives a line. */
function exchangeOf(reply: StreamAnswerTurn, now: number) {
  return [message, reply].map((turn) =>
    createElement(
      "div",
      { key: turn.id, className: "py-3" },
      createElement(StreamChatLine, {
        turn,
        writing: turn.kind === "answer" && turn.pending,
        now,
        person: PERSON,
      }),
    ),
  );
}

const WHOLE = "It is **blue** now.";

/** How much of the text there is after each press. */
const WRITTEN = ["It is **bl", "It is **blue** n", WHOLE];

/** The lines with more of the text that grows, or with a new one that begins. */
function withWords(
  lines: readonly StreamAnswerLine[],
): readonly StreamAnswerLine[] {
  const growing = lines.find((line) => line.kind === "text" && line.isGrowing);
  if (growing?.kind !== "text")
    return [
      ...lines,
      { ...textOf(`line-${lines.length}`, WRITTEN[0]), isGrowing: true },
    ];
  const text =
    WRITTEN.find((each) => each.length > growing.text.length) ?? WHOLE;
  return lines.map((line) => (line === growing ? { ...growing, text } : line));
}

/** The lines with the whole of the text that grows. */
const withWhole = (lines: readonly StreamAnswerLine[]) =>
  lines.map((line) =>
    line.kind === "text" && line.isGrowing ? textOf(line.entryId, WHOLE) : line,
  );

/** An answer that is being written, and a button for each thing that can come to it. */
function Tried() {
  const [lines, setLines] = useState<readonly StreamAnswerLine[]>([]);
  const [pending, setPending] = useState(true);
  const [now, setNow] = useState(AT);
  const presses: [string, () => void][] = [
    ["Write", () => setLines(withWords)],
    ["Whole", () => setLines(withWhole)],
    [
      "Use a tool",
      () =>
        setLines((before) => [
          ...before,
          toolOf(`line-${before.length}`, READ),
        ]),
    ],
    // A text that grew by then is not taken away: the line itself has to refuse it.
    ["End", () => setPending(false)],
    ["One minute later", () => setNow((before) => before + MINUTE_MS)],
  ];
  return createElement(
    "div",
    null,
    exchangeOf(answerOf(lines, pending), now),
    createElement(
      "div",
      { className: "flex flex-wrap gap-2" },
      presses.map(([name, onClick]) =>
        createElement(
          "button",
          { key: name, type: "button", className: "btn btn-sm", onClick },
          name,
        ),
      ),
    ),
  );
}

export const states: PartState[] = [
  {
    name: "exchange",
    draw: () =>
      createElement("div", null, exchangeOf(answer, AT + 3 * MINUTE_MS)),
  },
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
