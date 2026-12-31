/** Seconds under which an age reads as "just now". */
const JUST_NOW_S = 5;

/**
 * A compact relative age ("just now", "12s ago", "3m ago", "5h ago",
 * "3d ago") — the orchestrator-feed idiom extracted as a pure function so the
 * chat-session history rows (whose `lastActivityAt` spans days, not minutes)
 * and the live feed render ages identically. `now` is a parameter, not a
 * `Date.now()` read, so callers own the refresh cadence (the feed ticks a
 * signal; a modal snapshots on open) and specs stay deterministic.
 */
export function relativeTimeSince(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < JUST_NOW_S) return "just now";
  if (seconds < 60) return `${String(seconds)}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${String(minutes)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${String(hours)}h ago`;
  return `${String(Math.round(hours / 24))}d ago`;
}
