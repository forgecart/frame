/** The sentences of a passage, in the browser's own language where none is named. */
export function sentencesOf(passage: string, language?: string): string[] {
  if (!("Segmenter" in Intl)) return passage.split(/(?<=[.!?…])\s+/);
  const segmenter = new Intl.Segmenter(language, { granularity: "sentence" });
  return Array.from(segmenter.segment(passage), ({ segment }) =>
    segment.trim(),
  );
}
