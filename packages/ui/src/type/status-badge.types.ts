/**
 * The five tones a state can speak in. `neutral` is "no state worth a colour"
 * (a draft, an unknown value); the other four are daisyUI's semantic colours.
 */
export type StatusTone = "neutral" | "info" | "success" | "warning" | "error";

/**
 * How ONE value of a state field is drawn: its words, its tone and, optionally,
 * a glyph (an iconify class such as `lucide--check`).
 */
export interface StatusBadgeEntry {
  label: string;
  tone: StatusTone;
  icon?: string;
}

/**
 * A state field's whole vocabulary — every value the API can return, mapped to
 * its drawing. One map per domain (order states, payment states, …), declared
 * once beside the domain's types and handed to every `StatusBadge` of it.
 */
export type StatusBadgeMap = Readonly<Record<string, StatusBadgeEntry>>;
