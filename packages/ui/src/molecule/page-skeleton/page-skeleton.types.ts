/**
 * The page shapes a first load can stand in for — the four layouts the
 * dashboard's detail and settings pages are built on.
 *
 * - `detail-8-4`    — a main column beside a side column, 8 / 4 of twelve.
 * - `detail-3-2`    — the same, 3 / 2 of five (a wider side column).
 * - `form-stack`    — one column of cards (a create or edit form).
 * - `settings-card` — one column of cards under a section-level header (a
 *                     Settings child, whose `h1` is the Settings page's).
 */
export type PageSkeletonLayout =
  "detail-8-4" | "detail-3-2" | "form-stack" | "settings-card";
