/** The custom properties the command bar's two heights are published under, in px. */
const REACH = "--fc-stream-bar-h";
const LINE = "--fc-stream-bar-line-h";
/** What stands over the bar's one line, in a box of its own (styles/pages/layout.css). */
const PIECES = ".fc-command-bar-pieces";

/**
 * THE COMMAND BAR'S TWO HEIGHTS, PUBLISHED on the app surface, both up from its floor.
 *
 * `--fc-stream-bar-h` is THE WHOLE REACH: the bar's row — the plate, the gap the
 * plate floats above the floor by (`--fc-stream-bar-float`) and the home
 * indicator's inset — and THE PIECES standing over it: what a message carries, the
 * messages that wait, a line about the conversation. The row stands OVER the
 * surface's foot and takes no room there: this property IS the room. The surface
 * keeps that much of its height free, the content column takes it back to scroll
 * under the bar, and whatever must stand clear of the bar without being its child —
 * a band that rides above it — ends there (styles/pages/layout.css,
 * styles/core/overlay.css). All of them read ONE value written at ONE instant, so
 * the column's own box never moves while the bar grows: only its bottom padding
 * does, in the frame the bar grew.
 *
 * `--fc-stream-bar-line-h` is THE ROW ALONE, for what stands beside the pieces and
 * not under them. The plate's height is its one line's, or that of the text typed
 * into it, so it stays while pieces come and go.
 *
 * Both are measured, never assumed. An answer that comes up over the bar covers the
 * page for as long as it is read and counts in neither.
 *
 * A piece that comes or goes is told of ONE FRAME LATER. It lies deep in the bar, and
 * the room made for it is a change further up: made in the same frame, the browser
 * would hand that change out late and report it as an error. Until then nothing is
 * wrong, for the pieces lie over the page and move nothing in it.
 *
 * The properties exist exactly while a bar does: they are REMOVED when the bar goes,
 * so a reader's own fallback (`var(--fc-stream-bar-h, 0px)`) answers there, never a
 * stale height.
 *
 * Returns the function that stops the measuring and removes the properties.
 */
export function publishBarHeight(
  row: HTMLElement,
  surface: HTMLElement,
): () => void {
  if (typeof ResizeObserver === "undefined") return () => undefined;
  const pieces = row.querySelector<HTMLElement>(PIECES);
  const publish = (): void => {
    const line = row.offsetHeight;
    const reach = line + (pieces?.offsetHeight ?? 0);
    surface.style.setProperty(LINE, `${String(line)}px`);
    surface.style.setProperty(REACH, `${String(reach)}px`);
  };
  let nextFrame = 0;
  const measured = new ResizeObserver((changes) => {
    cancelAnimationFrame(nextFrame);
    if (changes.some(({ target }) => target === row)) publish();
    else nextFrame = requestAnimationFrame(publish);
  });
  measured.observe(row, { box: "border-box" });
  if (pieces !== null) measured.observe(pieces, { box: "border-box" });
  return () => {
    measured.disconnect();
    cancelAnimationFrame(nextFrame);
    surface.style.removeProperty(LINE);
    surface.style.removeProperty(REACH);
  };
}
