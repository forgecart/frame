/**
 * ESCAPE HAS ONE USE. What lies over the page, an open menu, a question or the
 * search, hears the key on the way down, before what has the focus under it — the
 * chat's box, a sheet — takes it for its own, and keeps it. The answer stops it.
 *
 * The keydown is cancelled as well: that suppresses the browser's close request,
 * so a question inside a top-layer `<dialog>` never closes the dialog beneath it.
 * A key somebody has taken already is nobody's any more, and one that ends a
 * composition was never meant for a window.
 */
export function takeEscape(
  document: Document,
  isMine: (event: KeyboardEvent) => boolean,
  act: () => void,
): () => void {
  function hear(event: KeyboardEvent): void {
    if (event.key !== "Escape" || event.isComposing || event.defaultPrevented)
      return;
    if (!isMine(event)) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  }
  document.addEventListener("keydown", hear, { capture: true });
  return () => document.removeEventListener("keydown", hear, { capture: true });
}
