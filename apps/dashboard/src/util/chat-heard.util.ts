import type { News, Row, Run } from "@frame/data/chat/chats.ts";
import { endWordsOf } from "@frame/data/chat/end-words.ts";
import type { ThreadState } from "@frame/data/chat/thread.ts";
import { finishParts, type PartInWriting } from "@frame/data/chat/words.ts";

import { NO_CHAT_CONTEXT } from "../type/chat-context.types.ts";
import type { ChatLiveChange } from "../type/chat-live.types.ts";
import type { ChatReplyEnding } from "../type/chat-outbox.types.ts";
import type {
  StreamTextLine,
  StreamToolLine,
} from "../type/stream/stream.types.ts";
import { wordsOfCall } from "./stream/stream-tool-label.ts";

const STOPPED_BY_PERSON = "agent_run.stopped_by_person";

/** Hears the engine's news of one conversation, and says what they are for a reader. */
export interface Ear {
  /** What this piece of news says, in order. It is told with the conversation before it and after it. */
  hear(
    news: News,
    before: ThreadState,
    after: ThreadState,
  ): readonly ChatLiveChange[];
  /** This message was said at the press, so its row says nothing. */
  sent(id: string): void;
  /** This message was never taken. Gives back whether it was said. */
  forget(id: string): boolean;
}

/** A call whose result has not come. */
interface OpenCall {
  readonly runId: string | null;
  readonly callId: string | null;
  /** How many lines stand for it. */
  readonly lines: number;
}

/** A row as it was told. */
type ToldRow = Pick<Extract<News, { kind: "row" }>, "row" | "finishedPart">;

/** A run that is over, and what was written of it and has no row yet. */
interface Ending {
  readonly run: Run;
  readonly parts: readonly PartInWriting[];
}

export function makeEar(): Ear {
  const said = new Set<string>();
  let calls: readonly OpenCall[] = [];
  /** Rows that came before the standing that gives their run its turn. */
  let early: readonly ToldRow[] = [];
  /** An end that was told while rows from before it are still on their way. */
  let ending: Ending | null = null;
  /** The highest place in the conversation when the newest standing was told. */
  let stoodAt = 0;

  /** Whether another run has not come to its end yet, as far as it was said here. */
  function isOfAnother(runId: string | null, after: ThreadState): boolean {
    const turn = ending?.run.id ?? after.working?.id;
    return runId !== null && turn !== undefined && runId !== turn;
  }

  function takeRow(
    { row, finishedPart }: ToldRow,
    after: ThreadState,
  ): ChatLiveChange[] {
    // One that the newest standing knew of comes late, and not early.
    const isKnown = ending === null && (row.place ?? 0) <= stoodAt;
    if (!isKnown && isOfAnother(row.runId, after)) {
      early = [...early, { row, finishedPart }];
      return [];
    }
    if (ending !== null)
      ending = { ...ending, parts: finishParts(ending.parts, finishedPart) };
    return sayRow({ row, finishedPart });
  }

  function sayRow({ row, finishedPart }: ToldRow): ChatLiveChange[] {
    const at = row.at.getTime();
    switch (row.kind) {
      case "person":
        return sayPerson(row);
      case "text": {
        const { id, runId, text } = row;
        const isPart = finishedPart > 0 && runId !== null;
        const entryId = isPart ? partId(runId, finishedPart) : id;
        return [
          { kind: "answered", line: { kind: "text", entryId, text }, at },
        ];
      }
      case "call": {
        const lines = toolLinesOf(row);
        const { runId, callId } = row;
        calls = [...calls, { runId, callId, lines: lines.length }];
        return lines.map((line) => ({ kind: "answered", line, at }));
      }
      case "result":
        return sayResult(row);
      default:
        return [];
    }
  }

  function sayPerson(row: Row): ChatLiveChange[] {
    if (row.takenBack || said.has(row.id)) return [];
    said.add(row.id);
    const line = {
      entryId: row.id,
      text: row.text,
      attachments: [],
      context: NO_CHAT_CONTEXT,
      at: row.at.getTime(),
    };
    return [{ kind: "said", line, origin: "queued" }];
  }

  /** It settles the earliest call of its run that has its id. One whose call was not heard settles none. */
  function sayResult(row: Row): ChatLiveChange[] {
    const call = calls.find(
      ({ callId, runId }) => callId === row.callId && runId === row.runId,
    );
    if (call === undefined) return [];
    calls = calls.filter((each) => each !== call);
    return Array.from({ length: call.lines }, () => ({
      kind: "resolved",
      toolId: row.callId ?? "",
      failed: row.failed,
    }));
  }

  return {
    hear(news, before, after) {
      if (news.kind === "words") {
        const { runId, part } = news.words;
        return isOfAnother(runId, after)
          ? []
          : growing(runId, part, before, after);
      }
      if (news.kind !== "standing" && news.kind !== "row") return [];

      const changes: ChatLiveChange[] = [];
      if (news.kind === "standing") {
        stoodAt = news.lastPlace;
        ending ??= endingOf(before, after);
      } else if (isNew(news.row, before, after))
        changes.push(...takeRow(news, after));

      if (ending !== null) {
        // After a break the standing comes first, and behind it the rows that were missed.
        if (after.place < stoodAt) return changes;
        changes.push(...sayEnd(ending));
        ending = null;
      }
      const waiting = early;
      early = waiting.filter(({ row }) => isOfAnother(row.runId, after));
      const ready = waiting.filter((told) => !early.includes(told));
      return [...changes, ...ready.flatMap(sayRow)];
    },
    sent(id) {
      said.add(id);
    },
    forget: (id) => said.delete(id),
  };
}

/** The id of a text, from its first words on. */
function partId(runId: string, part: number): string {
  return `${runId}.${String(part)}`;
}

/** Whether the row came into the conversation with this piece of news. */
function isNew(row: Row, before: ThreadState, after: ThreadState): boolean {
  const isIn = ({ rows }: ThreadState) =>
    rows.some((each) => each.id === row.id);
  return isIn(after) && !isIn(before);
}

/** All of a text so far; nothing for a call, for a text whose beginning is missing, and where no letter is new. */
function growing(
  runId: string,
  part: number,
  before: ThreadState,
  after: ThreadState,
): ChatLiveChange[] {
  if (after.writing === before.writing) return [];
  const written = after.writing.find(
    (each) => each.runId === runId && each.part === part,
  );
  if (written === undefined || !isText(written)) return [];
  const line: StreamTextLine = {
    kind: "text",
    entryId: partId(runId, part),
    text: written.text,
    isGrowing: true,
  };
  return [{ kind: "answered", line, at: Date.now() }];
}

function isText({ kind, gap }: PartInWriting): boolean {
  return kind === "text" && !gap;
}

/** The lines of a use of a tool: one, or one for each call that was made with it. */
function toolLinesOf({ id, tool, callId, text }: Row): StreamToolLine[] {
  const { parts, ...whole } = wordsOfCall(tool ?? "", text);
  const line = {
    ...whole,
    kind: "tool",
    entryId: id,
    toolId: callId ?? "",
    lane: null,
    status: "running",
  } as const;
  if (parts === undefined) return [line];
  return parts.map((part, at) => ({
    ...line,
    ...part,
    entryId: `${id}.${String(at + 1)}`,
  }));
}

/** The run that came to its end between the two; null where none did. */
function endingOf(before: ThreadState, after: ThreadState): Ending | null {
  const run = after.last;
  if (run === null || run.id !== before.working?.id) return null;
  const parts = before.writing.filter((part) => part.runId === run.id);
  return { run, parts };
}

/** What stays of a text that broke off, the reason where there is one to say, and the end. */
function sayEnd({ run, parts }: Ending): ChatLiveChange[] {
  const { id, state, endCode: code, endAt } = run;
  const at = endAt?.getTime() ?? Date.now();
  const lines = parts.filter(isText).map(({ part, text }): StreamTextLine => ({
    kind: "text",
    entryId: partId(id, part),
    text,
  }));
  const text = endWordsOf({ state, code, endAt });
  const isByPerson =
    state === "stopped" && (code === null || code === STOPPED_BY_PERSON);
  if (text !== null) {
    const line = { kind: "text", entryId: `${id}.end`, text } as const;
    lines.push(isByPerson ? line : { ...line, trouble: true });
  }
  return [
    ...lines.map((line): ChatLiveChange => ({ kind: "answered", line, at })),
    { kind: "ended", ending: replyEndingOf(state) },
  ];
}

function replyEndingOf(state: Run["state"]): ChatReplyEnding {
  if (state === "done") return "complete";
  return state === "stopped" ? "stopped" : "broken";
}
