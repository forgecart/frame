import { isFilledIn } from "./stream/stream-turn-touch.ts";

/** The content column, where the open pages stand. */
const PAGES = "#layout-content";
/** The boxes words are typed into. */
const BOXES =
  'textarea, [contenteditable], input:is(:not([type]), [type="text"], [type="number"], [type="email"], [type="url"], [type="tel"], [type="password"])';
/** A message that was not sent. */
const MESSAGE = ".fc-chat-message-input";
/** A picture on it, which goes with it. One that could not be uploaded is none. */
const PICTURE = '[data-status]:not([data-status="error"])';
/** A box somebody typed into. */
const MARK = "data-typed";

/** What typed words go with: the whole frame, or the content column alone. */
export type TypedWordsPlace = "frame" | "column";

/**
 * From here on, every box of an open page that somebody types into is marked. One that is
 * filled in already is marked at once: the server draws the first page, and a person can
 * type into it before this code has come. Returns the function that ends it.
 */
export function watchTypedWords(shell: HTMLElement): () => void {
  for (const column of shell.querySelectorAll(PAGES))
    for (const box of column.querySelectorAll(BOXES))
      if (isFilledIn(box)) box.toggleAttribute(MARK, true);

  function mark(event: Event): void {
    const box = event.target;
    if (!event.isTrusted || !(box instanceof Element) || !box.matches(BOXES))
      return;
    if (box.closest(PAGES) !== null) box.toggleAttribute(MARK, true);
  }
  shell.addEventListener("input", mark, { passive: true });
  return () => shell.removeEventListener("input", mark);
}

/**
 * Whether something somebody typed would go with `gone`: words in an open page, or a
 * message that was not sent, with its pictures; none stands in the column. An emptied
 * box holds nothing to lose.
 */
export function typedWordsStand(
  shell: HTMLElement,
  gone: TypedWordsPlace,
): boolean {
  if (gone === "column") return holdsWords(shell, `[${MARK}]`);
  if (shell.querySelector(`${MESSAGE} ${PICTURE}`) !== null) return true;
  return holdsWords(shell, `[${MARK}], ${MESSAGE} textarea`);
}

function holdsWords(shell: HTMLElement, boxes: string): boolean {
  return Array.from(shell.querySelectorAll<HTMLElement>(boxes)).some(
    (box) => wordsIn(box).trim() !== "",
  );
}

function wordsIn(box: HTMLElement): string {
  if (box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement)
    return box.value;
  return box.textContent;
}
