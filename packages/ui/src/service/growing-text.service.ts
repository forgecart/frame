"use client";

import { useLayoutEffect, useState } from "react";
import { createStore, useStore } from "zustand";

import { shownSoFar } from "../util/markdown-in-writing.ts";

/** So long after a text is whole nobody has to say that the answer goes on: mostly it was the last of it. */
const RESTS_MS = 600;

/** A text that is being written, with everything that came of it so far. */
export interface WritingText {
  readonly id: string;
  readonly source: string;
}

/** As much of it as can be shown. */
export interface ShownText {
  readonly id: string;
  readonly text: string;
}

export interface GrowingState {
  readonly shown: readonly ShownText[];
  /** A text grows, or has only just become whole: nobody else has to say that the answer goes on. */
  readonly isFresh: boolean;
}

/** When something is done later. Each gives the function that takes it back. */
export interface GrowingClock {
  frame(run: () => void): () => void;
  after(ms: number, run: () => void): () => void;
}

/**
 * WHAT THE ASSISTANT IS WRITING RIGHT NOW, for the one part that shows it.
 *
 * THE TEXTS ARE READ ONCE PER FRAME, however many pieces came by then. That a
 * text is over is taken in at once, so that it goes in the very moment in which
 * its whole comes.
 *
 * Whoever draws the texts is told only what changes for the eye: a text of which
 * nothing more can be shown stays the same object, and so does the state.
 */
export function makeGrowingText(clock: GrowingClock) {
  const store = createStore<GrowingState>()(() => ({
    shown: [],
    isFresh: false,
  }));
  /** The texts that are being written now, with their newest sources. */
  let writing: readonly WritingText[] = [];
  /** The source of each text that was read last. */
  const read = new Map<string, string>();
  /** What takes back the ordered frame, and the rest that runs; `null` for none. */
  let frame: (() => void) | null = null;
  let rest: (() => void) | null = null;

  function dropFrame(): void {
    frame?.();
    frame = null;
  }

  function dropRest(): void {
    rest?.();
    rest = null;
  }

  function beginRest(): void {
    dropRest();
    rest = clock.after(RESTS_MS, () => {
      rest = null;
      show(store.getState().shown);
    });
  }

  /** Takes over what is shown now, and tells it only when it is something else than before. */
  function show(next: readonly ShownText[]): void {
    const before = store.getState();
    const isSame =
      next.length === before.shown.length &&
      next.every((text, at) => text === before.shown[at]);
    const shown = isSame ? before.shown : next;
    const isFresh = shown.length > 0 || rest !== null;
    if (isSame && isFresh === before.isFresh) return;
    store.setState({ shown, isFresh });
  }

  /** What is shown of a text until it is read anew. */
  function shownOf(id: string): ShownText | undefined {
    return store.getState().shown.find((text) => text.id === id);
  }

  const isRead = ({ id, source }: WritingText) => read.get(id) === source;

  /** The same object as before when nothing more can be shown of it, and none when that is only blanks. */
  function readAnew({ id, source }: WritingText): ShownText | undefined {
    read.set(id, source);
    const text = shownSoFar(source);
    if (text.trim() === "") return undefined;
    const before = shownOf(id);
    return before?.text === text ? before : { id, text };
  }

  function draw(): void {
    frame = null;
    show(
      writing
        .map((text) => (isRead(text) ? shownOf(text.id) : readAnew(text)))
        .filter((text) => text !== undefined),
    );
  }

  return {
    store,

    /** Takes every text that is being written now; `isWriting` says that the answer goes on. */
    take(texts: readonly WritingText[], isWriting: boolean): void {
      if (!isWriting) {
        dropFrame();
        dropRest();
        writing = [];
        read.clear();
        show([]);
        return;
      }
      const ids = new Set(texts.map(({ id }) => id));
      const whole = writing.filter(({ id }) => !ids.has(id));
      writing = texts;
      for (const { id } of whole) read.delete(id);
      if (whole.length > 0) beginRest();

      if (texts.every(isRead)) dropFrame();
      else frame ??= clock.frame(draw);
      show(
        texts.map(({ id }) => shownOf(id)).filter((text) => text !== undefined),
      );
    },

    /** The part goes: nothing is on its way any more, and a `take` behind it reads every text anew. */
    end(): void {
      dropFrame();
      dropRest();
      read.clear();
    },
  };
}

/** The clock of the browser. */
export const browserClock: GrowingClock = {
  frame(run) {
    const ordered = requestAnimationFrame(run);
    return () => cancelAnimationFrame(ordered);
  },
  after(ms, run) {
    const ordered = setTimeout(run, ms);
    return () => clearTimeout(ordered);
  },
};

/** What is shown of the texts that are being written now, for the part that calls it. */
export function useGrowingText(
  texts: readonly WritingText[],
  isWriting: boolean,
): GrowingState {
  const [growing] = useState(() => makeGrowingText(browserClock));
  // Before the drawing, or a text that is whole would stand there twice for a moment.
  useLayoutEffect(
    () => growing.take(texts, isWriting),
    [growing, texts, isWriting],
  );
  useLayoutEffect(() => growing.end, [growing]);
  return useStore(growing.store);
}
