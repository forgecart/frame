import type { StreamAnswerLine } from "../../type/stream/stream.types.ts";

import { saysDone } from "./errand-prose.ts";

/** A letter or a figure: signs and white space alone are nothing to read. */
const WORD = /[\p{L}\p{N}]/u;

/**
 * Whether a text is read from its first words on, while the assistant still writes the rest: `words` is what
 * can be shown of it so far, `before` what the reply did and wrote until then.
 *
 * Words with the check mark of a thing done wait for the end, and are one line in the box then. So do words
 * behind a change: what became of it is known when the reply is over. To look something up or to open a page
 * changes nothing.
 */
export function isReadAtOnce(
  words: string,
  before: readonly StreamAnswerLine[],
): boolean {
  return WORD.test(words) && !saysDone(words) && !before.some(isChange);
}

/** A step that changes the shop or its site, or is about to. */
function isChange(line: StreamAnswerLine): boolean {
  if (line.kind !== "tool" || line.status === "failed") return false;
  return line.acts === "site" || line.acts === "shop";
}
