import { readEntities } from "@frame/ui/util/stream/stream-markdown.ts";
import { Marked, type Token, type Tokens } from "marked";

import { sentencesOf } from "../voice/speakable.ts";

const answers = new Marked({ gfm: true, breaks: true });

/** The mark the assistant opens the line with that says a thing is done. */
const CHECK = /^\s*[✓✔✅☑]\ufe0f?\s*/u;
/** An opening that says no more than the check mark does: "Done!", "All set." */
const OPENER = /^\S+(?:\s\S+)?[.!]$/u;

/** One passage of an answer: a heading, a paragraph or a row of a list. */
interface Passage {
  readonly isHeading: boolean;
  readonly tokens: readonly Token[];
}

/** The assistant says itself that it is done: its words open with the check mark, or the last passage does. */
export function saysDone(text: string): boolean {
  return CHECK.test(text) || closing(text) !== null;
}

/**
 * What was done, in one line: the first sentence of the last words that says more than that it is done,
 * without its check mark and without the marks that format it. Where the passage with the check mark stands
 * last, what is before it told of the work and is left out. `null` when there are no words.
 */
export function confirmationIn(text: string): string | null {
  const done = closing(text);
  const passages = done === null ? passagesOf(answers.lexer(text)) : [done];
  const written = passages.filter(({ isHeading }) => !isHeading);
  const sentences = (written.length > 0 ? written : passages)
    .map(proseOf)
    .flatMap((passage) => sentencesOf(passage))
    .map((sentence) => sentence.replace(CHECK, "").replace(/:$/, ""))
    .filter((sentence) => /[\p{L}\p{N}]/u.test(sentence));
  return (
    sentences.find((sentence) => !OPENER.test(sentence)) ??
    sentences.at(0) ??
    null
  );
}

/** The last passage, when it opens with the check mark. */
function closing(text: string): Passage | null {
  const last = passagesOf(answers.lexer(text)).at(-1);
  return last !== undefined && CHECK.test(proseOf(last)) ? last : null;
}

function proseOf({ tokens }: Passage): string {
  return readEntities(wordsOf(tokens)).replace(/\s+/g, " ").trim();
}

function passagesOf(tokens: readonly Token[]): Passage[] {
  return tokens.flatMap((token) => {
    switch (token.type) {
      case "heading":
      case "paragraph":
      case "text":
        return [{ isHeading: token.type === "heading", tokens: [token] }];
      case "list":
        return (token as Tokens.List).items.flatMap((item) =>
          passagesOf(item.tokens),
        );
      case "blockquote":
        return passagesOf((token as Tokens.Blockquote).tokens);
      default:
        return [];
    }
  });
}

/** The words of a passage, those of a piece of code and of a link as well. */
function wordsOf(tokens: readonly Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === "br") return " ";
      if (token.type === "image" || token.type === "html") return "";
      if ("tokens" in token && token.tokens !== undefined)
        return wordsOf(token.tokens);
      return "text" in token && typeof token.text === "string"
        ? token.text
        : "";
    })
    .join("");
}
