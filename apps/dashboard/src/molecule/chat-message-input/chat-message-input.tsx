"use client";

import {
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";

import { useWords } from "@frame/ui/words/words.ts";

import { CHAT_COMPOSER_LOOK } from "../../util/chat-composer-look.util.ts";
import { fitBox } from "../../util/chat-composer/box-height.ts";
import { withSentence } from "../../util/chat-composer/box-sentence.ts";
import styles from "./chat-message-input.module.css";
import { words } from "./words.ts";

/** The least width a line of words can be read in. */
const LINE_PX = 240;

/** The key code of a key that a composition takes. */
const COMPOSED = 229;

/** What another part can do with the box. Each has done its work when it returns. */
export interface ChatMessageInputHandle {
  /** Puts a prepared sentence behind what was typed, and the focus into the box. A closed box takes none. */
  putSentence: (text: string) => void;
  /** The box holds `text` in place of what stood there, with the caret behind it. It does not take the focus. */
  hold: (text: string) => void;
  /** What stands in the box. */
  typed: () => string;
  /** Not a sign stands in the box, also no space. */
  isBlank: () => boolean;
  /** Whether a line of words can be read in the box: a phone's has room for a few alone. */
  holdsLine: () => boolean;
  /** Puts the caret into the box. */
  focus: (options?: FocusOptions) => void;
}

interface ChatMessageInputProps {
  /** The box's accessible name, where it is not the part's own. */
  label?: string;
  /** The empty box's words, where they are not the part's own. */
  placeholder?: string;
  /** The box is closed: no letter goes in, and what stands in it stays. */
  disabled?: boolean;
  /**
   * Whether a send would be taken now. `false` keeps the box open for typing and the draft
   * in it, unlike `disabled`, which closes the box.
   */
  sendable?: boolean;
  /** Whether a send would wait behind a running reply instead of going now. */
  queueing?: boolean;
  /** The work can be stopped. */
  stoppable?: boolean;
  /** It is being stopped: the button says so and takes no second press. */
  stopping?: boolean;
  /** What stands over the row. */
  top?: ReactNode;
  /** What stands before the words. */
  start?: ReactNode;
  /** What stands right behind the words. */
  children?: ReactNode;
  /** What stands right behind the button that stops. */
  besideStop?: ReactNode;
  /** Gets the words of a send, without the blanks around them, and says whether they were taken. */
  onSend: (text: string) => boolean;
  /** The button that stops was pressed. */
  onStop: () => void;
  /** Hears the whole text after each change by the person and after a prepared sentence, and an empty one once a message was taken. */
  onTyped?: (text: string) => void;
  ref?: Ref<ChatMessageInputHandle>;
}

/**
 * THE BOX IN WHICH A PERSON WRITES TO THE ASSISTANT: a text box that grows with its words, the
 * arrow that sends them and, while work can be stopped, a button that stops it. It knows no
 * conversation: whoever uses it says what a send does (`onSend`) and whether its words were taken.
 *
 * Enter sends and Shift+Enter begins a new line. Nothing is sent while the box is blank, closed
 * (`disabled`) or cannot deliver yet (`sendable`); the arrow then puts the caret in the box. The
 * stop stands BESIDE the send and is never closed with the box: a message written while the
 * assistant works is taken and waits its turn, and with `queueing` the arrow and the empty box say so.
 *
 * WHAT OTHER PARTS STAND IN IT: `top` over the row, each thing there a piece of its own above the
 * bar (`fc-chat-piece`, styles/pages/layout.css); in the row `start` before the words, `children`
 * right behind them and `besideStop` behind the button that stops.
 *
 * THE BOX ITSELF HOLDS THE WORDS, and nobody keeps a second copy: what is read is read off it, and
 * what is written is in it at once, so no letter typed meanwhile is lost.
 *
 * It is never a positioned box: the command bar places what stands over the row.
 */
export function ChatMessageInput({
  label,
  placeholder,
  disabled = false,
  sendable = true,
  queueing = false,
  stoppable = false,
  stopping = false,
  top,
  start,
  children,
  besideStop,
  onSend,
  onStop,
  onTyped,
  ref,
}: ChatMessageInputProps) {
  const said = useWords(words);
  const look = CHAT_COMPOSER_LOOK;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  /** A character that shows stands in the box. */
  const [written, setWritten] = useState(false);
  const canSend = !disabled && sendable && written;

  /** Who hears of the words now: the handle stays the same one. */
  const typedRef = useRef(onTyped);

  /** The box is fitted to what stands in it now, and the arrow follows. */
  const read = useCallback((box: HTMLTextAreaElement) => {
    fitBox(box);
    setWritten(box.value.trim() !== "");
  }, []);

  useLayoutEffect(() => {
    typedRef.current = onTyped;
  }, [onTyped]);

  // A person can type before the page is ready, and nobody has heard of those words yet.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box === null) return;
    read(box);
    if (box.value !== "") typedRef.current?.(box.value);
  }, [read]);

  useImperativeHandle(
    ref,
    () => ({
      putSentence(text) {
        const box = boxRef.current;
        if (box === null || box.disabled) return;
        write(box, withSentence(box.value, text));
        read(box);
        box.focus();
        caretToEnd(box);
        // The sentence is what the person looks for: a box that is full goes with it.
        box.scrollTop = box.scrollHeight;
        typedRef.current?.(box.value);
      },
      hold(text) {
        const box = boxRef.current;
        if (box === null) return;
        write(box, text);
        read(box);
        // A caret placed in a box without the focus takes the focus along in Safari, and opens a phone's keyboard.
        if (box.matches(":focus")) caretToEnd(box);
      },
      typed: () => boxRef.current?.value ?? "",
      isBlank: () => (boxRef.current?.value ?? "") === "",
      holdsLine: () => (boxRef.current?.clientWidth ?? 0) >= LINE_PX,
      focus: (options) => boxRef.current?.focus(options),
    }),
    [read],
  );

  function onInput(): void {
    const box = boxRef.current;
    if (box === null) return;
    read(box);
    onTyped?.(box.value);
  }

  /**
   * Plain Enter sends. With Shift it is a new line, with Command or Control the page's, and during
   * a composition it ends the word: Safari says so by the key code alone.
   */
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== "Enter") return;
    if (event.shiftKey || event.metaKey || event.ctrlKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === COMPOSED) return;
    event.preventDefault();
    submit();
  }

  /** Send what stands in the box. Whatever comes of it, the caret is in the box afterwards: the next message is typed while this one is answered. */
  function submit(): void {
    const box = boxRef.current;
    if (box === null) return;
    const text = box.value.trim();
    if (!disabled && sendable && text !== "" && onSend(text)) {
      write(box, "");
      read(box);
      onTyped?.("");
    }
    box.focus();
  }

  /** Stop the work. The caret goes back to the box: the button leaves, the correction is typed. */
  function halt(): void {
    if (stopping) return;
    onStop();
    boxRef.current?.focus();
  }

  return (
    <div className="fc-chat-message-input block">
      <div
        className={look.root}
        data-appearance="bar"
        data-testid="chat-composer"
      >
        <div className={look.over}>{top}</div>
        <div className={look.row}>
          <div className={styles["fc-chat-place"]}>
            <div className={look.row}>
              {start}
              <div
                className={`relative flex min-w-0 flex-1 ${disabled ? "opacity-60" : ""}`.trim()}
              >
                <textarea
                  ref={boxRef}
                  className={`relative ${look.box}`}
                  rows={1}
                  placeholder={emptyBoxWords(said, queueing, placeholder)}
                  aria-label={label ?? said.label}
                  disabled={disabled}
                  onInput={onInput}
                  onKeyDown={onKeyDown}
                />
              </div>
              {children}
            </div>
          </div>
          {/* The send stands beside the stop, because a message sent meanwhile is taken and waits
              its turn. While the work is being stopped the button is not `disabled`: the focus
              would fall out of it. */}
          {stoppable && (
            <button
              type="button"
              className={look.stop}
              title={stopping ? said.stopping : undefined}
              aria-label={stopping ? said.stopping : said.stop}
              aria-busy={stopping ? true : undefined}
              aria-disabled={stopping ? true : undefined}
              data-testid="chat-stop-button"
              onMouseDown={keepCaret}
              onClick={halt}
            >
              <span
                className={
                  stopping
                    ? "loading loading-spinner loading-xs"
                    : look.stopIcon
                }
                aria-hidden="true"
              />
            </button>
          )}
          {besideStop}
          {/* THE ARROW is there while something is written. Written words that cannot go yet
              leave it dimmed, and a press puts the caret in the box. */}
          <div className={`${styles["fc-chat-shared-place"]} max-sm:ms-1`}>
            <button
              type="button"
              className={`${look.send} ${canSend ? "" : "opacity-70"}`.trim()}
              disabled={disabled}
              inert={!written}
              aria-label={queueing ? said.queue : said.send}
              data-queueing={queueing}
              data-testid="chat-send-button"
              onMouseDown={keepCaret}
              onClick={submit}
            >
              <span className={look.sendIcon} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What the empty box says: the queue's words while a send would wait, else those of whoever uses it, or the part's own. */
function emptyBoxWords(
  said: { readonly queuePlaceholder: string; readonly placeholder: string },
  queueing: boolean,
  placeholder?: string,
): string {
  return queueing ? said.queuePlaceholder : (placeholder ?? said.placeholder);
}

/** Written only when the words change: a write empties the browser's own undo history. */
function write(box: HTMLTextAreaElement, text: string): void {
  if (box.value !== text) box.value = text;
}

function caretToEnd(box: HTMLTextAreaElement): void {
  box.setSelectionRange(box.value.length, box.value.length);
}

/** A press on one of the box's own buttons leaves the focus, and the caret, in the box. */
function keepCaret(event: MouseEvent): void {
  event.preventDefault();
}
