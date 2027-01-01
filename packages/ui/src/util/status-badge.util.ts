import type {
  StatusBadgeEntry,
  StatusBadgeMap,
  StatusTone,
} from "../type/status-badge.types.ts";

/**
 * Tone → the pill's colour classes. Soft on a semantic colour; ghost where
 * there is no state to colour. THE one place a tone becomes daisyUI classes:
 * `StatusBadge` draws its pill from it, so a state cannot wear one colour in
 * one place and another elsewhere.
 */
export const STATUS_TONE_CLASSES: Readonly<Record<StatusTone, string>> = {
  neutral: "badge-ghost",
  info: "badge-soft badge-info",
  success: "badge-soft badge-success",
  warning: "badge-soft badge-warning",
  error: "badge-soft badge-error",
};

/** One value's drawing in its domain's vocabulary; a value the map does not know is drawn as itself, neutral. */
export function statusBadgeEntry(
  map: StatusBadgeMap,
  value: string,
): StatusBadgeEntry {
  return map[value] ?? { label: value, tone: "neutral" };
}
