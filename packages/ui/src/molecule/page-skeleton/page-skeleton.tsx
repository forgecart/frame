"use client";

import { useWords } from "../../words/words.ts";
import { CardSkeleton } from "../card-skeleton/card-skeleton.tsx";
import { PageHeader } from "../page-header/page-header.tsx";
import type { PageSkeletonLayout } from "./page-skeleton.types.ts";
import { words } from "./words.ts";

/** Layout → the page grid. Breakpoints read the PAGE's own width, never the window. */
const LAYOUT_GRID: Record<PageSkeletonLayout, string> = {
  "detail-8-4": "grid grid-cols-1 gap-6 @3xl/page:grid-cols-12",
  "detail-3-2": "grid grid-cols-1 gap-6 @3xl/page:grid-cols-5",
  "form-stack": "flex flex-col gap-6",
  "settings-card": "flex flex-col gap-6",
};

/** Layout → the main column. */
const LAYOUT_MAIN: Record<PageSkeletonLayout, string> = {
  "detail-8-4": "flex min-w-0 flex-col gap-6 @3xl/page:col-span-8",
  "detail-3-2": "flex min-w-0 flex-col gap-6 @3xl/page:col-span-3",
  "form-stack": "flex min-w-0 flex-col gap-6",
  "settings-card": "flex min-w-0 flex-col gap-6",
};

/** Layout → the side column; empty where the layout has none. */
const LAYOUT_SIDE: Record<PageSkeletonLayout, string> = {
  "detail-8-4": "flex min-w-0 flex-col gap-6 @3xl/page:col-span-4",
  "detail-3-2": "flex min-w-0 flex-col gap-6 @3xl/page:col-span-2",
  "form-stack": "",
  "settings-card": "",
};

/**
 * THE page skeleton — a whole page's FIRST load, drawn in the shape of the page
 * that is coming: the page header as its own skeleton, then card skeletons laid
 * out on the page's real grid. One part instead of a centred spinner per detail
 * page, so the frame a merchant sees while a record loads is the frame the
 * record lands in and nothing jumps.
 *
 * Use it for the `skeleton` phase only (`usePageLoad`, `util/page-load.util.ts`):
 * nothing is drawn for a read that lands inside 150 ms, and a REFRESH never
 * returns here — it keeps the content.
 *
 * The inner element is its own `@container/page`, so the grid breaks by the
 * page's width wherever the skeleton stands, and it is the live region:
 * `role="status"`, `aria-busy`, and one sentence for a screen reader.
 *
 * @example
 * if (load.skeleton) return <PageSkeleton layout="detail-8-4" />;
 */
export function PageSkeleton({
  layout,
  header = true,
  sections = 2,
}: {
  layout: PageSkeletonLayout;
  /** Draw the page header's skeleton; `false` where the page keeps its real header up while its body loads. */
  header?: boolean;
  /** How many cards the main column stands for. */
  sections?: number;
}) {
  const said = useWords(words);
  return (
    <div className="block">
      <div
        className="@container/page"
        role="status"
        aria-busy="true"
        data-testid="page-skeleton"
      >
        <span className="sr-only">{said.loading}</span>

        {header && (
          <PageHeader
            title=""
            // A Settings child's header is a section under the Settings page's own `h1`.
            level={layout === "settings-card" ? "section" : "page"}
            loading
          />
        )}

        <div className={LAYOUT_GRID[layout]}>
          <div className={LAYOUT_MAIN[layout]}>
            {Array.from({ length: Math.max(1, sections) }, (_, section) => (
              <CardSkeleton key={section} preset="stack" rows={2} />
            ))}
          </div>

          {LAYOUT_SIDE[layout] && (
            <div className={LAYOUT_SIDE[layout]}>
              <CardSkeleton preset="stack" rows={1} />
              <CardSkeleton preset="kpi" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
