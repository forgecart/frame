"use client";

import { useMemo } from "react";

import { Avatar } from "@frame/ui/atom/avatar/avatar.tsx";
import { StreamProse } from "@frame/ui/atom/stream-prose/stream-prose.tsx";
import { useGrowingText } from "@frame/ui/service/growing-text.service.ts";
import { relativeTimeSince } from "@frame/ui/util/relative-time.util.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { ChatTypingIndicator } from "../../../atom/chat-typing-indicator/chat-typing-indicator.tsx";
import type {
  StreamAnswerTurn,
  StreamChatTurn,
  StreamSaidTurn,
} from "../../../type/stream/stream.types.ts";
import { answerBlocks } from "../../../util/stream/stream-answer-blocks.ts";
import { StreamToolRun } from "../stream-tool-run/stream-tool-run.tsx";
import { words } from "./words.ts";

/** Who wrote the messages. */
interface Person {
  readonly name: string;
  readonly email: string | null;
}

interface StreamChatLineProps {
  turn: StreamChatTurn;
  /** The answer is still being written and nothing stands under it yet. */
  writing?: boolean;
  /** The column's one clock, in epoch ms: the age of the line is told against it. */
  now: number;
  /** `null` while nobody is known: then a message has no picture. */
  person: Person | null;
}

/**
 * ONE LINE OF THE CONVERSATION in the stream — what the merchant said, on the
 * right in a tinted box under their own avatar, letter by letter as they typed
 * it, or what the assistant answered, on the left in the order it produced it:
 * each block of prose drawn as the markdown it is, every tool called between two
 * of them folded into ONE row, and the typing dots while more is on its way and
 * no such row says so.
 *
 * A TEXT GROWS WHERE IT WILL STAND. Its whole takes its place in the same
 * element. To a screen reader it is there when it is whole.
 *
 * It draws the turn it is handed; it sends nothing and asks nobody. Neither side
 * draws a rule: the lines between the conversation and the pages are the page
 * turns' own.
 */
export function StreamChatLine({
  turn,
  writing = false,
  now,
  person,
}: StreamChatLineProps) {
  const age = relativeTimeSince(turn.at, now);
  return (
    <div className="block min-w-0">
      {turn.kind === "said" ? (
        <Said turn={turn} age={age} person={person} />
      ) : (
        <Answer turn={turn} age={age} writing={writing} />
      )}
    </div>
  );
}

/** What the merchant said. */
function Said({
  turn,
  age,
  person,
}: {
  turn: StreamSaidTurn;
  age: string;
  person: Person | null;
}) {
  const said = useWords(words);
  return (
    <div className="flex min-w-0 flex-row-reverse gap-3">
      {person && <Avatar email={person.email} name={person.name} size={28} />}
      <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5">
        <p className="text-base-content/60 shrink-0 text-xs" data-ground-ink="">
          {said.you(age)}
        </p>
        <div className="bg-accent/10 rounded-box text-base-content flex max-w-[85%] min-w-0 flex-col gap-2 px-3.5 py-2.5 text-sm leading-6">
          <p className="break-words whitespace-pre-wrap">
            <span>{turn.text}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

/** What the assistant answered. */
function Answer({
  turn: { id, lines, pending },
  age,
  writing,
}: {
  turn: StreamAnswerTurn;
  age: string;
  writing: boolean;
}) {
  const said = useWords(words);
  // The same list for the same lines: each new one is taken in anew.
  const texts = useMemo(
    () =>
      lines
        .filter((line) => line.kind === "text")
        .filter(({ isGrowing }) => isGrowing)
        .map(({ entryId, text }) => ({ id: entryId, source: text })),
    [lines],
  );
  const { shown, isFresh } = useGrowingText(texts, writing);
  const blocks = answerBlocks(
    lines,
    new Map(shown.map((each) => [each.id, each.text])),
  );
  const last = blocks.at(-1);
  /** More is on its way, and neither a run of tools at the end says so nor a text that grows there. */
  const awaits = writing && last?.kind !== "tools" && !isFresh;

  return (
    <div className="flex min-w-0 gap-3">
      <span
        className="rounded-selector bg-base-200 text-base-content/70 flex size-7 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <span className="iconify lucide--bot-message-square size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-base-content/60 shrink-0 text-xs" data-ground-ink="">
          {said.assistant(age)}
        </p>
        <div
          className="text-base-content flex min-w-0 flex-col gap-2 self-stretch text-sm leading-6"
          aria-busy={pending ? "true" : undefined}
        >
          {blocks.map((block) =>
            block.kind === "prose" ? (
              <StreamProse
                key={block.key}
                source={block.text}
                aria-hidden={block.isGrowing ? "true" : undefined}
                data-testid="stream-answer-prose"
              />
            ) : (
              <StreamToolRun
                key={block.key}
                runId={`${id}.${block.key}`}
                steps={block.steps}
                last={pending && block === last}
              />
            ),
          )}
          {awaits && (
            <ChatTypingIndicator data-testid="stream-bubble-writing" />
          )}
        </div>
      </div>
    </div>
  );
}
