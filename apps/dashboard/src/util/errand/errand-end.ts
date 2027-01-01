import type { ChatReplyEnding } from "../../type/chat-outbox.types.ts";
import type { ErrandEnd } from "../../type/errand.types.ts";
import type { StreamAnswerLine } from "../../type/stream/stream.types.ts";

import { confirmationIn, saysDone } from "./errand-prose.ts";

/**
 * How an errand ended for the person, by all that was answered to it and by how the reply came to its end.
 *
 * It ended quietly when the last words say with their check mark that it is done, or when something was done
 * and nothing was written: one line in the box is enough then. All other words are something the assistant has
 * to say, whatever was done before them.
 */
export function errandEnd(
  lines: readonly StreamAnswerLine[],
  ending: Exclude<ChatReplyEnding, "left">,
): ErrandEnd {
  const said = lines.filter((line) => line.kind === "text");
  if (said.some((line) => line.trouble === true)) return { kind: "speaks" };
  if (ending === "stopped") return { kind: "stopped" };
  if (ending === "broken")
    return { kind: lines.length === 0 ? "silent" : "speaks" };
  const last = said.at(-1)?.text;
  if (last !== undefined) {
    return saysDone(last)
      ? { kind: "quiet", confirmation: confirmationIn(last) }
      : { kind: "speaks" };
  }
  const hasActed = lines.some(
    (line) =>
      line.kind === "tool" && line.status === "done" && line.acts !== undefined,
  );
  return hasActed ? { kind: "quiet", confirmation: null } : { kind: "silent" };
}
