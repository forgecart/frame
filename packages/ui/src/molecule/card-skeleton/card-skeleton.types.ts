/**
 * The card-shaped loading placeholders, one per widget body the dashboard draws.
 *
 * - `kpi`   — a value block over its sublabel line.
 * - `chart` — one 260px plot area.
 * - `stack` — `rows` card rows.
 * - `rank`  — `rows` label/value pairs over the bar a rank list draws.
 * - `grid`  — `rows` table rows, which are taller than card rows.
 * - `band`  — the realtime strip's chips, side by side rather than stacked.
 *
 * The union is the guard: a widget picks the body it HAS, and the geometry of
 * that body is fixed once in `card-skeleton.tsx` rather than per call site, so a
 * placeholder and the content that replaces it cannot drift to different heights.
 */
export type CardSkeletonPreset =
  "kpi" | "chart" | "stack" | "rank" | "grid" | "band";
