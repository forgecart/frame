"use client";

import { Skeleton } from "@frame/ui/atom/skeleton/skeleton.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import type {
  DlListRow,
  DlSkeletonColumnShape,
} from "../../type/overview/design-language.types.ts";
import { words } from "./words.ts";

/** The frame of a row, here alone: the real row and the grey one share it. */
const ROW_CLASSES =
  "flex min-h-[3.25rem] items-center gap-3 rounded-box border border-base-300/60 px-3 py-2.5";

/** Column → the variant of its grey shape. */
const SHAPE_VARIANT: Record<DlSkeletonColumnShape, "text" | "rect" | "circle"> =
  {
    text: "text",
    avatar: "circle",
    thumb: "rect",
    badge: "rect",
    actions: "rect",
  };

/** Column → width. `text` is the only one that grows. */
const SHAPE_WIDTH: Record<DlSkeletonColumnShape, string> = {
  text: "100%",
  avatar: "2rem",
  thumb: "2.5rem",
  badge: "4rem",
  actions: "4.5rem",
};

/** Column → height, that of the real thing whose place it holds. */
const SHAPE_HEIGHT: Record<DlSkeletonColumnShape, string> = {
  text: "1rem",
  avatar: "2rem",
  thumb: "2.5rem",
  badge: "1.25rem",
  actions: "1.75rem",
};

/** Column → its cell. Only the text takes the width that is left; the others keep their size. */
const SHAPE_CELL: Record<DlSkeletonColumnShape, string> = {
  text: "min-w-0 grow",
  avatar: "shrink-0",
  thumb: "shrink-0",
  badge: "shrink-0",
  actions: "ml-auto shrink-0",
};

/**
 * A plain list and its grey rows in one part, so the two cannot drift apart.
 * The list itself says that it is loading; a screen reader hears nothing of the
 * grey shapes.
 */
export function DlList({
  columns,
  rows = [],
  loading = false,
  rowCount = 5,
  ariaLabel,
}: {
  columns: readonly DlSkeletonColumnShape[];
  rows?: readonly DlListRow[];
  loading?: boolean;
  /** How many grey rows there are while it loads. */
  rowCount?: number;
  ariaLabel: string;
}) {
  const texts = useWords(words);
  if (loading)
    return (
      <div
        className="flex flex-col gap-2"
        role="status"
        aria-busy="true"
        data-testid="dl-list-skeleton"
        aria-label={texts.loading(ariaLabel)}
      >
        {Array.from({ length: rowCount }, (_, row) => (
          <div key={row} className={ROW_CLASSES}>
            {columns.map((shape, index) => (
              <div key={index} className={SHAPE_CELL[shape]}>
                <Skeleton
                  variant={SHAPE_VARIANT[shape]}
                  width={SHAPE_WIDTH[shape]}
                  height={SHAPE_HEIGHT[shape]}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  return (
    <div
      className="flex flex-col gap-2"
      data-testid="dl-list-loaded"
      aria-label={ariaLabel}
    >
      {rows.map((row) => (
        <div key={row.id} className={ROW_CLASSES}>
          <div className="size-8 shrink-0 rounded-full bg-base-300" />
          <div className="min-w-0 grow">
            <p className="truncate text-sm font-medium">{row.name}</p>
            <p className="truncate text-xs text-base-content/50">{row.sub}</p>
          </div>
          <span className={`badge badge-sm shrink-0 ${row.badge.classes}`}>
            {row.badge.label}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm ml-auto shrink-0"
            aria-label={texts.rowActions}
          >
            <span
              className="iconify lucide--ellipsis size-4"
              aria-hidden="true"
            />
          </button>
        </div>
      ))}
    </div>
  );
}
