"use client";

import { CardSkeleton } from "@frame/ui/molecule/card-skeleton/card-skeleton.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import { useStream } from "../../../service/stream.service.ts";
import type { StreamPageTurn } from "../../../type/stream/stream.types.ts";
import { words } from "./words.ts";

/** The page's header — its trail and its title — before the first row. */
const SHIMMER_HEAD_PX = 120;

/** One stack row: the card skeleton's 2.5rem bar and its 0.75rem gap. */
const SHIMMER_ROW_PX = 52;

/** Rows for a turn whose height was never measured, and the most any turn draws. */
const SHIMMER_ROWS_UNMEASURED = 6;
const SHIMMER_ROWS_MAX = 16;

/** As many rows as the turn's height holds under its header. */
function rowsIn(height: number | null): number {
  if (height === null) return SHIMMER_ROWS_UNMEASURED;
  const fit = Math.floor((height - SHIMMER_HEAD_PX) / SHIMMER_ROW_PX);
  return Math.min(SHIMMER_ROWS_MAX, Math.max(1, fit));
}

/**
 * AN UNMOUNTED TURN'S SHIMMER — the product's own skeleton, headed by the
 * turn's trail and title as its page last drew them, at the height that page
 * last had (the frame sets it), so the reader knows which page is coming back
 * before it does.
 *
 * The title is a paragraph, never a heading: every live page draws its own
 * `h1`, and a shimmer is no page. The skeleton's rows fill the turn's height
 * and are decoration — hidden from assistive technology, which reads the
 * trail, the title and the note.
 *
 * A turn that is not drawn because ANOTHER page of its store family holds what
 * the merchant typed says so, and offers both ways on: to that page, or this
 * one drawn in its place — which lets go of what was typed there.
 */
export function StreamTurnShimmer({
  turn,
  label,
  live = false,
  nameOf,
}: {
  turn: StreamPageTurn;
  /** What the turn is called — its page's title, else what the navigation calls it. */
  label: string;
  /** The turn's page is on its way — the shimmer stands only until it is drawn. */
  live?: boolean;
  /** What another turn is called, by the same rule as `label`. */
  nameOf: (turn: StreamPageTurn) => string;
}) {
  const said = useWords(words);
  const goTo = useStream((stream) => stream.goTo);
  const drawInstead = useStream((stream) => stream.drawInstead);
  /** The page of the turn's store family that holds what the merchant typed. */
  const holder = useStream((stream) => (live ? null : stream.holderOf(turn)));
  /** What the page this turn waits for is called; `null` when nothing keeps the turn from being drawn. */
  const other = holder && nameOf(holder);

  return (
    <div className="contents">
      <div
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
        data-testid="stream-turn-shimmer"
      >
        <div className="flex min-w-0 flex-col gap-1">
          {turn.trail && (
            <p
              className="text-base-content/70 truncate text-sm"
              data-testid="stream-turn-shimmer-trail"
            >
              {turn.trail}
            </p>
          )}
          <p
            className="truncate text-xl font-semibold"
            data-testid="stream-turn-shimmer-title"
          >
            {label}
          </p>
        </div>

        {holder && other && (
          <div
            className="border-base-content/10 bg-base-200/60 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-4 py-3 text-sm"
            role="note"
            data-testid="stream-turn-waits"
          >
            <p className="min-w-0 flex-1 basis-64">
              {said.notDrawn} <span className="font-medium">{other}</span>{" "}
              {said.sharesData}
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm btn-neutral"
                onClick={() => goTo(holder.id)}
                data-testid="stream-turn-waits-go"
              >
                {said.goTo(other)}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => drawInstead(turn.id)}
                data-testid="stream-turn-waits-draw"
              >
                {said.drawInstead}
              </button>
            </div>
          </div>
        )}

        <div className="contents" aria-hidden="true">
          <CardSkeleton preset="stack" rows={rowsIn(turn.height)} />
        </div>
      </div>
    </div>
  );
}
