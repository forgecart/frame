import type { Run, WordsTold } from "./chats.ts";

/** A part of an answer that has no row yet. */
export interface PartInWriting {
  readonly runId: string;
  readonly attempt: number;
  readonly part: number;
  readonly kind: "text" | "call";
  readonly text: string;
  /** Its beginning is not known, so no letter of it is shown. */
  readonly gap: boolean;
  readonly tool: string | null;
}

/**
 * Takes a piece into the parts that are being written, ordered by their number.
 * A letter that comes twice stands there once, and a piece that begins behind
 * the end of its text is passed over, because letters would be missing.
 * The very same list comes back when nothing in it changed.
 */
export function joinWords(
  writing: readonly PartInWriting[],
  words: WordsTold,
): readonly PartInWriting[] {
  const { runId, attempt, part } = words;
  if (writing.some((each) => each.runId !== runId || each.attempt !== attempt))
    return [firstWords(words)];

  const known = writing.find((each) => each.part === part);
  if (known === undefined)
    return [
      ...writing.filter((each) => each.part < part),
      firstWords(words),
      ...writing.filter((each) => each.part > part),
    ];

  const text = joinedText(known.text, words);
  if (text === null || (text === known.text && !known.gap)) return writing;
  return writing.map((each) =>
    each === known ? { ...known, text, gap: false } : each,
  );
}

/** Takes away every part up to this number: their whole texts stand in the conversation. With 0 it takes none. */
export function finishParts(
  writing: readonly PartInWriting[],
  part: number,
): readonly PartInWriting[] {
  return keep(writing, (each) => each.part > part);
}

/** Takes the parts away that the working run does not write: those of another run, and those of an earlier try. */
export function standingParts(
  writing: readonly PartInWriting[],
  working: Run | null,
): readonly PartInWriting[] {
  return keep(
    writing,
    (each) => each.runId === working?.id && each.attempt >= working.attempt,
  );
}

/** A part of which nothing is there yet. Without its beginning it has a gap and no text. */
function firstWords(words: WordsTold): PartInWriting {
  const { runId, attempt, part, kind, tool } = words;
  const gap = !words.whole && words.start > 0;
  const text = gap ? "" : words.text;
  return { runId, attempt, part, kind, text, gap, tool };
}

/** The text with the piece in it; null when the piece brings nothing or does not join. */
function joinedText(text: string, words: WordsTold): string | null {
  if (words.whole) return words.text.length >= text.length ? words.text : null;
  const joins = words.start <= text.length;
  const reachesBeyond = words.start + words.text.length > text.length;
  return joins && reachesBeyond
    ? text.slice(0, words.start) + words.text
    : null;
}

/** The parts that stay; the very same list when all of them do. */
function keep(
  writing: readonly PartInWriting[],
  stays: (each: PartInWriting) => boolean,
): readonly PartInWriting[] {
  const kept = writing.filter(stays);
  return kept.length === writing.length ? writing : kept;
}
