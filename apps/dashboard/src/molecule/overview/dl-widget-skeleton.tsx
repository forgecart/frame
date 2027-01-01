"use client";

import { Skeleton } from "@frame/ui/atom/skeleton/skeleton.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import type {
  DlSkeletonColumnShape,
  DlWidgetSkeletonSpec,
} from "../../type/overview/design-language.types.ts";
import {
  WIDGET_BODY_HEIGHT,
  WIDGET_BODY_ROWS,
} from "../../util/overview/geometry.ts";
import { DlList } from "./dl-list.tsx";
import { words } from "./words.ts";

/** The columns of `rows` when its card names none. */
const DEFAULT_ROW_COLUMNS: readonly DlSkeletonColumnShape[] = [
  "avatar",
  "text",
  "badge",
  "actions",
];

/**
 * The grey shapes that hold the place of a card's body while it loads, one
 * drawing for each kind of body. It is a container of its own, so it follows its
 * own width and not that of the window, and no shape in it is wider than it.
 */
export function DlWidgetSkeleton({ spec }: { spec: DlWidgetSkeletonSpec }) {
  return (
    <div className="block @container/skeleton">
      <Shapes spec={spec} />
    </div>
  );
}

function Shapes({ spec }: { spec: DlWidgetSkeletonSpec }) {
  const texts = useWords(words);
  const height = WIDGET_BODY_HEIGHT[spec.shape];
  const rowCount = spec.rows ?? WIDGET_BODY_ROWS[spec.shape];
  const rowIndexes = Array.from({ length: rowCount }, (_, index) => index);
  switch (spec.shape) {
    case "chart":
      return (
        <div className="flex flex-col gap-3">
          <Skeleton variant="text" width="min(9rem, 100%)" height="1.75rem" />
          <Skeleton variant="rect" height={height} />
        </div>
      );
    case "rank":
      return (
        <div className="flex flex-col gap-4">
          {rowIndexes.map((row) => (
            <div key={row} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 basis-44">
                  <Skeleton variant="line" />
                </div>
                <div className="shrink-0 basis-20">
                  <Skeleton variant="line" />
                </div>
              </div>
              <Skeleton variant="rect" height={height} />
            </div>
          ))}
        </div>
      );
    case "rows":
      // The grey rows are the list's own, so they have the frame of its real ones.
      return (
        <DlList
          columns={spec.columns ?? DEFAULT_ROW_COLUMNS}
          loading
          rowCount={rowCount}
          ariaLabel={texts.rows}
        />
      );
    case "band":
      return (
        <div className="flex flex-wrap items-center gap-2">
          <div className="max-w-full basis-60">
            <Skeleton variant="rect" height={height} />
          </div>
          <div className="max-w-full basis-32">
            <Skeleton variant="rect" height={height} />
          </div>
        </div>
      );
    case "ring":
      return (
        <div className="flex flex-col items-center gap-4 @md/skeleton:flex-row @md/skeleton:items-center @md/skeleton:gap-5">
          <div className="size-28 shrink-0 @md/skeleton:size-34">
            <Skeleton variant="circle" width="100%" height="100%" />
          </div>
          <div className="flex w-full min-w-0 flex-col gap-3">
            {rowIndexes.map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0 basis-32">
                  <Skeleton variant="line" />
                </div>
                <div className="shrink-0 basis-16">
                  <Skeleton variant="line" />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case "strip":
      return <Skeleton variant="text" width="60%" height={height} />;
    default:
      // `stack` and `grid` are one drawing at two heights.
      return (
        <div className="flex flex-col gap-3">
          {rowIndexes.map((row) => (
            <Skeleton key={row} variant="rect" height={height} />
          ))}
        </div>
      );
  }
}
