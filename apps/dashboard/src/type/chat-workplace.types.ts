import type { ChatComposerSubmission } from "./chat-attachment.types.ts";
import type { ChatContextReference } from "./chat-context.types.ts";
import type { ChatReplyEnding } from "./chat-outbox.types.ts";
import type { EditorMarkColour } from "./editor-mark.types.ts";
import type { StreamAnswerLine } from "./stream/stream.types.ts";

/** What a workplace holds selected, as its chip in the composer names it. */
export type ChatWorkplaceSelection = Pick<
  ChatContextReference,
  "label" | "detail" | "icon" | "route" | "file" | "mark"
> & {
  /** What the empty box asks for while it stands. Left out: what should change about it. */
  readonly asks?: string;
};

/** A page of a workplace, as its chip in the composer names it. It is a page of the storefront, unless it says otherwise. */
export type ChatWorkplacePage = Pick<
  ChatContextReference,
  "label" | "detail" | "icon" | "route" | "file"
> &
  Partial<Pick<ChatContextReference, "kind">>;

/** A thread at a workplace, and the number and the colour it wears there. */
export interface ChatWorkplaceThread {
  readonly id: string;
  readonly index: number;
  readonly colour: EditorMarkColour;
}

/**
 * How far a message is that a workplace took:
 *
 * - `opening`: a thread is being opened for it;
 * - `opened`: it runs in the thread that was opened for it;
 * - `waiting`: its thread still answers what was said before;
 * - `continued`: it runs in a thread that was there already;
 * - `failed`: it reached no thread, and can be tried again.
 */
export type ChatHandoffStep =
  "opening" | "opened" | "waiting" | "continued" | "failed";

/** What a thread at a workplace answers to one message. */
export interface ChatWorkplaceReply {
  /** What it wrote and ran so far. */
  readonly lines: readonly StreamAnswerLine[];
  /** How it came to its end; `null` while it is on its way. */
  readonly ending: ChatReplyEnding | null;
}

/** Where a message went that a workplace took. */
export interface ChatHandoff {
  readonly step: ChatHandoffStep;
  /** The thread it runs in; `null` until there is one. */
  readonly thread: ChatWorkplaceThread | null;
  /** What was selected as it was sent, by its name and in the colour it has at the workplace. */
  readonly name: string;
  readonly colour: EditorMarkColour;
  /** What is answered to it, as it is written; `null` until the message is in its thread. */
  readonly reply: ChatWorkplaceReply | null;
}

/**
 * A PLACE BESIDE THE CONVERSATION — a canvas. Its pages stand in the
 * composer's row, as what the next message is about; the conversation answers
 * it.
 *
 * WHAT IS PICKED ON A PAGE THERE STANDS IN THEIR PLACE, and while it does the
 * next message is the workplace's: it runs in a thread there, and the
 * conversation keeps the merchant's line and where the work went.
 */
export interface ChatWorkplace {
  /** The pages the merchant has before them there: the open one, or the ones they selected. */
  readonly pages: readonly ChatWorkplacePage[];
  /** What is picked on a page; `null` for nothing. */
  readonly selection: ChatWorkplaceSelection | null;
  /** Set where no thread is opened: the conversation answers a message on what is picked there as well. */
  readonly asksConversation?: true;
  /** The thread the next message goes on in; `null` while one would be opened for it. */
  readonly thread: ChatWorkplaceThread | null;
  /** The threads that stand there now. */
  readonly threads: readonly ChatWorkplaceThread[];
  /** The next message would wait: the thread it goes to is still answering. */
  readonly busy: boolean;
  /** What was picked there last is written in at once, so the keyboard stays there. Left out: it never does. */
  keepsKeys?(): boolean;
  /**
   * Run a message on what is selected now — in the thread an earlier message
   * opened on it, else in a new one. It starts when it is read and says
   * how far it is, at once and at every step; its last word is `opened`,
   * `continued` or `failed`. Read again, it tries again.
   *
   * The thread works with its box folded: nothing opens at the workplace until there is
   * something to read ({@link unfold}).
   */
  take(message: ChatComposerSubmission): AsyncIterable<ChatHandoff>;
  /** The merchant goes to a thread: it is brought before them, open. The keyboard goes there too, or stays where it is. */
  reveal(threadId: string, takesKeyboard: boolean): void;
  /** A thread has something to say: its box opens where it stands, and nothing else moves. `false` when they do not see it there. */
  unfold(threadId: string): boolean;
  /** Its box folds up again. */
  fold(threadId: string): void;
  /** The merchant sees its box open. */
  isOpen(threadId: string): boolean;
  /** What is picked is let go: it was left out, or a selection on a page of the conversation took its place. */
  release(): void;
  /** The merchant leaves one of its pages out of what the chat is told. */
  leave(route: string): void;
  /**
   * Escape. A panel open over it closes. Else what they picked is let go.
   * Else the pages they see selected are let go. Select stays in their hand: only its own button
   * turns it off. `false` when there was nothing of it.
   */
  letGo(): boolean;
}

/** The chat a workplace stands beside. */
export interface ChatWorkplaceHost {
  /** The workplace is there. Returns what to call when it goes. */
  attach(place: ChatWorkplace): () => void;
  /**
   * The merchant picked something at the workplace, or pressed a page: it stands for the next
   * message, and the caret goes to the chat's box, unless the workplace keeps it
   * ({@link ChatWorkplace.keepsKeys}).
   */
  pick(place: ChatWorkplace): void;
}
