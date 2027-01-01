/**
 * What the box holds once a prepared sentence was put into it: the sentence on a line of its own
 * behind what was typed, of which nothing changes. One that is the last line already is not put there twice.
 */
export function withSentence(typed: string, sentence: string): string {
  const line = sentence.trim();
  if (line === "") return typed;
  if (typed.trim() === "") return line;
  if (`\n${typed}`.endsWith(`\n${line}`)) return typed;
  return typed.endsWith("\n") ? typed + line : `${typed}\n${line}`;
}
