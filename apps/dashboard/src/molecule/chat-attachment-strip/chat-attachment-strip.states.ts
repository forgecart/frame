import { createElement, useState } from "react";

import type { PictureBytes } from "@frame/data/chat/chats.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { ChatAttachmentStrip } from "./chat-attachment-strip.tsx";

const bytesOf = (base64: string) =>
  Uint8Array.from(atob(base64), (sign) => sign.charCodeAt(0));

// Both let a trace of the ground through. Behind a picture that lets none through the browser leaves the ground out as
// soon as it knows that, sooner or later, and the round corners then have another shade from one drawing to the next.

/** A PNG of one colour, 160 x 120. */
const WIDE = bytesOf(
  "iVBORw0KGgoAAAANSUhEUgAAAKAAAAB4AQMAAABPbGssAAAAA1BMVEU7gp6RRnMhAAAAAXRSTlP+GuMHfQAAABlJREFUeNrtwQENAAAAwqD3T20PBxQAAA8GCdgAAXuUjBsAAAAASUVORK5CYII=",
);

/** A PNG of one colour, 120 x 160. */
const HIGH = bytesOf(
  "iVBORw0KGgoAAAANSUhEUgAAAHgAAACgAQMAAAD9xzrTAAAAA1BMVEXZiksFQNu8AAAAAXRSTlP+GuMHfQAAABhJREFUeNrtwQEBAAAAgiD/r25IQAEA8GQKAAABeqceOgAAAABJRU5ErkJggg==",
);

const PNG = "image/png";

const SVG: PictureBytes = {
  kind: "image/svg+xml",
  bytes: new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="teal"/></svg>',
  ),
};

/** Twenty bytes that say they are a PNG. */
const BROKEN: PictureBytes = { kind: PNG, bytes: new Uint8Array(20) };

const wide = { id: "wide", kind: PNG, sent: WIDE };
const high = { id: "high", kind: PNG, sent: HIGH };

/** The pictures of `tried`, which are read. */
const READ = [
  { id: "first", kind: PNG },
  { id: "second", kind: PNG },
];

const noPicture = () => Promise.reject(new Error("There is no picture."));

/** A reading that waits for its answer. */
interface Question {
  readonly id: string;
  readonly answer: (picture: PictureBytes) => void;
}

/** Two pictures that are out of sight at first, what was asked for them, and a button for each answer. */
function Tried() {
  const [isThere, setIsThere] = useState(true);
  const [asked, setAsked] = useState<readonly string[]>([]);
  const [ended, setEnded] = useState<readonly string[]>([]);
  /** The oldest stands first. */
  const [questions, setQuestions] = useState<readonly Question[]>([]);

  const readPicture = (id: string, signal: AbortSignal) => {
    setAsked((before) => [...before, id]);
    signal.addEventListener("abort", () =>
      setEnded((before) => [...before, id]),
    );
    return new Promise<PictureBytes>((answer) => {
      setQuestions((before) => [...before, { id, answer }]);
    });
  };
  /** Gives the oldest question its answer. */
  const answer = (pictureFor: (id: string) => PictureBytes) => {
    const question = questions.at(0);
    question?.answer(pictureFor(question.id));
    setQuestions((before) => before.slice(1));
  };
  const presses: [string, () => void][] = [
    [
      "Answer",
      () =>
        answer((id) => ({ kind: PNG, bytes: id === "first" ? WIDE : HIGH })),
    ],
    ["Answer with an SVG", () => answer(() => SVG)],
    ["Answer with a broken one", () => answer(() => BROKEN)],
    ["Take away", () => setIsThere(false)],
  ];

  return createElement(
    "div",
    null,
    // It stays in sight, so that the pictures do too while a button is pressed.
    createElement(
      "div",
      { className: "bg-base-100 sticky top-0 z-10 flex flex-wrap gap-2" },
      presses.map(([name, onClick]) =>
        createElement(
          "button",
          { key: name, type: "button", className: "btn btn-sm", onClick },
          name,
        ),
      ),
      createElement("p", { "data-testid": "asked" }, asked.join(", ")),
      createElement("p", { "data-testid": "ended" }, ended.join(", ")),
    ),
    createElement("div", { className: "h-[150vh]" }),
    isThere &&
      createElement(ChatAttachmentStrip, { pictures: READ, readPicture }),
  );
}

export const states: PartState[] = [
  {
    name: "two",
    draw: () =>
      createElement(ChatAttachmentStrip, {
        pictures: [wide, high],
        readPicture: noPicture,
      }),
  },
  {
    name: "gone",
    draw: () =>
      createElement(ChatAttachmentStrip, {
        pictures: [wide, { id: "gone", kind: PNG }],
        readPicture: noPicture,
      }),
  },
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
