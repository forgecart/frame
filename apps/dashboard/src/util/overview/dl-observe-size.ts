/** A border box, in CSS pixels. */
export interface DlBoxSize {
  readonly width: number;
  readonly height: number;
}

/** The border box one observation reports — the spec's own field, the rect as fallback. */
export function borderBoxOf(entry: ResizeObserverEntry): DlBoxSize {
  const box = entry.borderBoxSize.at(0);
  if (box) return { width: box.inlineSize, height: box.blockSize };
  return { width: entry.contentRect.width, height: entry.contentRect.height };
}
