import { createElement, Fragment, useReducer, useState } from "react";

import type { Run } from "@frame/data/chat/chats.ts";
import { MONTH_USED_UP } from "@frame/data/chat/end-words.ts";
import { beginThread } from "@frame/data/chat/thread.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { overTheBar } from "../../sheet/over-the-bar.ts";
import { chatOfflineLine } from "../../util/chat-offline-words.util.ts";
import { waitWords } from "../../util/chat-queue-words.util.ts";
import { ChatActivityStrip } from "../chat-activity-strip/chat-activity-strip.tsx";
import { ChatArchivedLine } from "../chat-archived-line/chat-archived-line.tsx";
import { ChatOfflineLine } from "./chat-offline-line.tsx";

const WORKING: Run = {
  id: "run-title",
  attempt: 1,
  messageId: null,
  state: "working",
  endCode: null,
  endAt: null,
};

/** The line while the connection is lost and the assistant works, a new object each time. */
function noConnection() {
  return chatOfflineLine({
    connection: "lost",
    faultCode: null,
    thread: { ...beginThread("one"), working: WORKING },
    monthRefused: null,
    now: new Date("2027-01-21T10:00:00Z"),
  });
}

/** The line on the day after the month's work was used up. */
function monthUsedUp() {
  return chatOfflineLine({
    connection: "following",
    faultCode: null,
    thread: {
      ...beginThread("one"),
      last: {
        ...WORKING,
        state: "failed",
        endCode: MONTH_USED_UP,
        endAt: new Date("2027-01-20T10:00:00Z"),
      },
    },
    monthRefused: null,
    now: new Date("2027-01-21T10:00:00Z"),
  });
}

function shown(name: string, lineOf: typeof noConnection): PartState {
  return {
    name,
    draw: () =>
      overTheBar(
        createElement(ChatOfflineLine, {
          line: lineOf(),
          onRetry: () => undefined,
        }),
      ),
  };
}

function button(label: string, onClick: () => void) {
  return createElement("button", { type: "button", onClick }, label);
}

/** The three lines over the box, which can be drawn again and taken away, a box to write in, and how often their buttons were told. */
function Tried() {
  const [isTaken, setIsTaken] = useState(false);
  const [, drawAgain] = useReducer((drawings: number) => drawings + 1, 0);
  const [retries, setRetries] = useState(0);
  const [newChats, setNewChats] = useState(0);

  const text = waitWords("other-run", 1);
  return createElement(
    Fragment,
    null,
    createElement("textarea", { "aria-label": "Box" }),
    createElement(
      "div",
      { className: "flex gap-2" },
      button("Take away", () => setIsTaken(true)),
      button("Draw again", drawAgain),
    ),
    createElement(
      "p",
      { "data-testid": "told" },
      `Retry: ${retries}, New chat: ${newChats}`,
    ),
    overTheBar(
      createElement(ChatOfflineLine, {
        line: isTaken ? null : noConnection(),
        onRetry: () => setRetries((before) => before + 1),
      }),
      createElement(ChatArchivedLine, {
        isShown: !isTaken,
        onLeft: () => setNewChats((before) => before + 1),
      }),
      createElement(ChatActivityStrip, {
        view: isTaken || text === null ? null : { kind: "waiting", text },
      }),
    ),
  );
}

export const states: PartState[] = [
  shown("no-connection", noConnection),
  shown("month", monthUsedUp),
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
