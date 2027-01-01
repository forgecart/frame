import { createElement, useEffect, useState, type ComponentProps } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import type {
  StreamAnswerLine,
  StreamToolLine,
} from "../../../type/stream/stream.types.ts";
import { answerBlocks } from "../../../util/stream/stream-answer-blocks.ts";
import type { ToolWords } from "../../../util/stream/stream-tool-label.ts";
import { StreamToolRun } from "./stream-tool-run.tsx";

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

const LOOK: ToolWords = {
  running: "Looking at the page",
  done: "Looked at the page",
  failed: "Could not look at the page",
  unfinished: "Did not finish looking at the page",
  icon: "lucide--eye",
};

const stepOf = (
  entryId: string,
  words: ToolWords,
  more: Partial<StreamToolLine> = {},
): StreamToolLine => ({
  kind: "tool",
  entryId,
  toolId: `call-${entryId}`,
  lane: null,
  words,
  detail: null,
  status: "done",
  ...more,
});

const running = [
  stepOf("read", READ),
  stepOf("change", CHANGE, { status: "running" }),
];

const done = [
  stepOf("read", READ, { detail: "pages/home.json" }),
  stepOf("change", CHANGE, { detail: "sections/hero.json" }),
  stepOf("look", LOOK, { detail: "pages/home/preview" }),
];

const failed = [
  stepOf("read", READ),
  stepOf("change", CHANGE, { status: "failed" }),
  stepOf("look", LOOK),
];

const toOpen = stepOf("change", CHANGE, {
  detail: "sections/hero.json",
  asked: { text: '{ "title": "**Larger** <b>now</b>" }', isCut: false },
  came: {
    text: Array.from(
      { length: 40 },
      (_, index) => `Line ${index + 1} of the hero section`,
    ).join("\n"),
    isCut: true,
  },
});

/** A row whose buttons are pressed once it is drawn: its own, and that of each step that has one. */
function Opened(props: ComponentProps<typeof StreamToolRun>) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  useEffect(() => {
    for (const button of box?.querySelectorAll("button") ?? []) button.click();
  }, [box]);
  return createElement(
    "div",
    { ref: setBox },
    createElement(StreamToolRun, props),
  );
}

/** The rows of the lines that the event `frame-tool-lines` of the window brought last. */
function Given() {
  const [lines, setLines] = useState<readonly StreamAnswerLine[]>([]);
  useEffect(() => {
    const take = (event: Event) =>
      setLines((event as CustomEvent<readonly StreamAnswerLine[]>).detail);
    window.addEventListener("frame-tool-lines", take);
    return () => window.removeEventListener("frame-tool-lines", take);
  }, []);
  return answerBlocks(lines, new Map()).map(
    (block) =>
      block.kind === "tools" &&
      createElement(StreamToolRun, {
        key: block.key,
        runId: block.key,
        steps: block.steps,
      }),
  );
}

export const states: PartState[] = [
  {
    name: "running",
    draw: () =>
      createElement(StreamToolRun, {
        runId: "running",
        steps: running,
        last: true,
      }),
  },
  {
    name: "done",
    draw: () => createElement(StreamToolRun, { runId: "done", steps: done }),
  },
  {
    name: "several-open",
    draw: () => createElement(Opened, { runId: "several-open", steps: done }),
  },
  {
    name: "failed",
    draw: () =>
      createElement(StreamToolRun, { runId: "failed", steps: failed }),
  },
  {
    name: "step-open",
    noPicture: true,
    draw: () => createElement(Opened, { runId: "step-open", steps: [toOpen] }),
  },
  { name: "given", noPicture: true, draw: () => createElement(Given) },
];
