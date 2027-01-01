import type {
  StreamAnswerBlock,
  StreamAnswerLine,
  StreamTextLine,
  StreamToolLine,
  StreamToolStatus,
  StreamToolText,
} from "../../type/stream/stream.types.ts";
import type { ToolWords } from "./stream-tool-label.ts";

/** One step of a run as its timeline draws it. */
export interface ToolRunStep {
  readonly key: string;
  readonly status: StreamToolStatus;
  readonly label: string;
  readonly detail: string | null;
  /** The rail icon's classes beside `iconify size-3.5` — full literals. */
  readonly icon: string;
  /** The label's ink. */
  readonly tone: string;
  /** What was asked, or `null`. */
  readonly asked: StreamToolText | null;
  /** What came back, or `null`. */
  readonly came: StreamToolText | null;
  /** What it did, one by one, when it did several things at once; else empty. */
  readonly parts: readonly {
    readonly label: string;
    readonly detail: string | null;
  }[];
}

/** A run as its one row draws it. */
export interface ToolRunView {
  /** Something is still on its way: a step in flight, or an answer still being written under it. */
  readonly live: boolean;
  readonly label: string;
  /** The row label's classes beside `min-w-0 truncate` — the shimmer while live, else none. */
  readonly tone: string;
  readonly steps: readonly ToolRunStep[];
  /** The timeline closes with "Done": the run is over and every step came back. */
  readonly done: boolean;
}

/** The language's one shimmer, on words: daisyUI's own, resting at the settled row's ink. */
const LIVE_TONE = "skeleton skeleton-text bg-base-content/50";

const STEP_ICONS: Readonly<Record<Exclude<StreamToolStatus, "done">, string>> =
  {
    running: "lucide--loader-circle animate-spin motion-reduce:animate-none",
    failed: "lucide--circle-x text-error",
    unfinished: "lucide--circle-slash",
  };

const STEP_TONES: Readonly<Record<StreamToolStatus, string>> = {
  running: "text-base-content/80",
  done: "text-base-content/80",
  failed: "text-error",
  unfinished: "text-base-content/60",
};

/**
 * WHAT AN ANSWER DRAWS. Every text entry that says something is a block of prose of its own — the
 * agent sends a block whole, so each is a markdown document by itself — and every tool called
 * between two of them joins ONE run, keyed by its first call so the row keeps its place and its
 * open state while steps join it. An entry of blank text draws nothing and breaks no run. A quiet
 * line and a crash are a block each, and the next tool begins a new run.
 *
 * `shown` says, by the `entryId` of a text that is still being written, what can be shown of it.
 * While it has nothing for a text, that text draws nothing and breaks no run.
 */
export function answerBlocks(
  lines: readonly StreamAnswerLine[],
  shown: ReadonlyMap<string, string>,
): readonly StreamAnswerBlock[] {
  return lines.reduce<readonly StreamAnswerBlock[]>(
    (blocks, line) => withLine(blocks, line, shown),
    [],
  );
}

/** The blocks with one more line: a tool joins the run it follows or opens one, all else stands alone. */
function withLine(
  blocks: readonly StreamAnswerBlock[],
  line: StreamAnswerLine,
  shown: ReadonlyMap<string, string>,
): readonly StreamAnswerBlock[] {
  switch (line.kind) {
    case "text": {
      const prose = proseOf(line, shown);
      return prose.text.trim() === "" ? blocks : [...blocks, prose];
    }
    case "quiet": {
      const { entryId, says, text } = line;
      return [...blocks, { kind: "quiet", key: entryId, says, text }];
    }
    case "crash": {
      const { entryId, crash, at } = line;
      return [...blocks, { kind: "crash", key: entryId, crash, at }];
    }
    case "tool": {
      const open = blocks.at(-1);
      if (open?.kind !== "tools")
        return [...blocks, runOf(line.entryId, [line])];
      return [...blocks.slice(0, -1), runOf(open.key, [...open.steps, line])];
    }
  }
}

/** A text as its block, under its line's own id, so that the whole text takes the place of the growing one. */
function proseOf(
  { entryId, text, isGrowing }: StreamTextLine,
  shown: ReadonlyMap<string, string>,
): Extract<StreamAnswerBlock, { kind: "prose" }> {
  return isGrowing
    ? {
        kind: "prose",
        key: entryId,
        text: shown.get(entryId) ?? "",
        isGrowing,
      }
    : { kind: "prose", key: entryId, text };
}

function runOf(
  key: string,
  steps: readonly StreamToolLine[],
): StreamAnswerBlock {
  return { kind: "tools", key, steps };
}

/**
 * A RUN AS ITS ROW. `last` says the answer is still being written and this run is its last block:
 * the row is live while a step is in flight or more may follow, and reads the step in flight — or,
 * between two steps, what the last one did. At rest one step reads as itself and several as a count.
 */
export function toolRunView(
  steps: readonly StreamToolLine[],
  last: boolean,
): ToolRunView {
  const live = last || steps.some((step) => step.status === "running");
  const unfinished = countOf(steps, "unfinished");
  return {
    live,
    label: live ? liveLabel(steps) : settledLabel(steps, unfinished),
    tone: live ? LIVE_TONE : "",
    steps: steps.map(stepOf),
    done: !live && unfinished === 0,
  };
}

function stepOf(step: StreamToolLine): ToolRunStep {
  const { entryId, status, detail, words, asked, came, parts } = step;
  return {
    key: entryId,
    status,
    label: stepLabel(step),
    detail,
    icon: status === "done" ? words.icon : STEP_ICONS[status],
    tone: STEP_TONES[status],
    asked: asked ?? null,
    came: came ?? null,
    parts: (parts ?? []).map((part) => ({
      label: wordsIn(part.words, status),
      detail: part.detail,
    })),
  };
}

/** A step in words: its lane when a lane made the call, then what it is doing or what became of it. */
function stepLabel(step: StreamToolLine): string {
  const lane = step.lane === null ? "" : `${step.lane} · `;
  return `${lane}${wordsIn(step.words, step.status)}`;
}

/** The words of a status, with an ellipsis while it runs. */
function wordsIn(words: ToolWords, status: StreamToolStatus): string {
  return status === "running" ? `${words.running}…` : words[status];
}

function liveLabel(steps: readonly StreamToolLine[]): string {
  const current =
    steps.filter((step) => step.status === "running").at(-1) ?? steps.at(-1);
  return current === undefined ? "" : stepLabel(current);
}

function settledLabel(
  steps: readonly StreamToolLine[],
  unfinished: number,
): string {
  const [only] = steps;
  if (steps.length === 1 && only !== undefined) return stepLabel(only);
  const failed = countOf(steps, "failed");
  return [
    `Used ${String(steps.length)} tools`,
    ...(failed > 0 ? [`${String(failed)} failed`] : []),
    ...(unfinished > 0 ? [`${String(unfinished)} unfinished`] : []),
  ].join(" · ");
}

function countOf(
  steps: readonly StreamToolLine[],
  status: StreamToolStatus,
): number {
  return steps.filter((step) => step.status === status).length;
}
