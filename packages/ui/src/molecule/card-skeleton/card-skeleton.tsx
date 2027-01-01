import { Skeleton } from "../../atom/skeleton/skeleton.tsx";
import type { CardSkeletonPreset } from "./card-skeleton.types.ts";

/**
 * The preset's BODY HEIGHT, fixed here and nowhere else — three numbers for one
 * shape is three pages that jump by different amounts when their data lands.
 * They are the heights of the LOADED bodies: `rank` is the bar under a rank
 * row's label, `grid` a table row, `band` a realtime chip.
 */
const PRESET_HEIGHT: Record<CardSkeletonPreset, string> = {
  kpi: "2rem",
  chart: "260px",
  stack: "2.5rem",
  rank: "0.375rem",
  grid: "3.25rem",
  band: "2.75rem",
};

/**
 * How many rows a preset draws when the caller names no count. It lives beside
 * the height because it is the same decision: a row count spelled at the call
 * site is a placeholder that differs per page for no reason a merchant can see.
 */
const PRESET_ROWS: Record<CardSkeletonPreset, number> = {
  kpi: 1,
  chart: 1,
  stack: 3,
  rank: 5,
  grid: 4,
  band: 2,
};

/** The band's chips are two widths — a headline figure beside a shorter one. */
const BAND_CHIP_WIDTHS: readonly string[] = ["15rem", "8rem"];

/**
 * The card-shaped skeletons — `kpi`, `chart`, `stack`, `rank`, `grid`, `band`.
 *
 * It renders the CARD too, not just the shimmer inside one: a skeleton drawn
 * without its panel is why a loading widget and a loaded widget sit at different
 * elevations, and the card is the part a merchant's eye tracks while the number
 * arrives.
 *
 * The `preset` names the BODY the widget has, so the placeholder and the content
 * that replaces it share one geometry.
 *
 * The `label` persists through the load wherever the caller has one, so the
 * card's identity is stable from first paint; without one the card draws a
 * placeholder line in its place. The parent owns the timing — a widget draws
 * this part only in the `skeleton` phase of `useLoadingPhase`, never on a
 * refresh that still holds data.
 */
export function CardSkeleton({
  preset,
  label = "",
  rows,
}: {
  preset: CardSkeletonPreset;
  /** Persisted through the load; empty draws a placeholder line instead. */
  label?: string;
  /** In place of the preset's own count, for a widget whose body has a fixed one. */
  rows?: number;
}) {
  return (
    <div
      className="card"
      role="status"
      aria-busy="true"
      data-testid={`card-skeleton-${preset}`}
    >
      <div className="card-body gap-3 p-4">
        {label ? (
          <span
            className="text-sm text-base-content/60"
            data-testid="card-label"
          >
            {label}
          </span>
        ) : (
          <Skeleton variant="text" width="40%" height="1rem" />
        )}
        <Body preset={preset} rows={rows ?? PRESET_ROWS[preset]} />
      </div>
    </div>
  );
}

function Body({ preset, rows }: { preset: CardSkeletonPreset; rows: number }) {
  const height = PRESET_HEIGHT[preset];
  const rowIndexes = Array.from({ length: rows }, (_, index) => index);
  switch (preset) {
    case "kpi":
      return (
        <>
          <Skeleton variant="rect" width="6rem" height={height} />
          <Skeleton variant="line" width="6rem" />
        </>
      );
    case "chart":
      return <Skeleton variant="rect" height={height} />;
    case "rank":
      return (
        <div className="flex flex-col gap-4">
          {rowIndexes.map((row) => (
            <div key={row} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <Skeleton variant="line" width="11rem" />
                <Skeleton variant="line" width="5rem" />
              </div>
              <Skeleton variant="rect" height={height} />
            </div>
          ))}
        </div>
      );
    case "band":
      return (
        <div className="flex flex-wrap items-center gap-2">
          {rowIndexes.map((row) => (
            <Skeleton
              key={row}
              variant="rect"
              width={BAND_CHIP_WIDTHS[row % BAND_CHIP_WIDTHS.length]}
              height={height}
            />
          ))}
        </div>
      );
    default:
      // `stack` and `grid` are ONE drawing at two geometries: a column of body
      // rows, sized and counted by the preset's own maps.
      return rowIndexes.map((row) => (
        <Skeleton key={row} variant="rect" height={height} />
      ));
  }
}
