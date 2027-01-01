import type {
  ToolReach,
  ToolWords,
} from "../../util/stream/stream-tool-label.ts";
import type { ChatAttachmentView } from "../chat-attachment.types.ts";
import type { ChatMessageContext } from "../chat-context.types.ts";
import type { ChatHandoff } from "../chat-workplace.types.ts";

/**
 * A PAGE the merchant opened — one turn of the stream, drawn by the turn
 * outlet from its URL while it is live and standing as a shimmer of its last
 * measured height while it is not.
 *
 * A turn is a VISIT, never a URL: opening a page that is already a turn
 * further up appends another turn, and the two stay two.
 */
export interface StreamPageTurn {
  readonly kind: "page";
  /** `<stream>.<n>` — minted once, never reused. */
  readonly id: string;
  /** The URL the turn draws — path, query and fragment. */
  readonly url: string;
  /**
   * How many times the turn's PATH was replaced under it (a create page
   * handing over to its record, a bounce) — the frame draws a fresh page
   * whenever it moves, and re-binds the page it holds whenever only the query
   * or the fragment did.
   */
  readonly draw: number;
  /** The page's own title, read off its header once it has drawn one. */
  readonly title: string | null;
  /** The crumbs before the title, joined; `''` for a page that draws none. */
  readonly trail: string | null;
  /** The turn's last measured height in px; `null` until it is first read. */
  readonly height: number | null;
  /**
   * The data the page shares with other pages (`family` of its page file) — at
   * most one turn of a family is live at a time.
   * `null`: the page's state is its own.
   */
  readonly family: string | null;
  /**
   * The path of the page when it HOSTS panes — a frame with a place for pages
   * of its own (Settings). Every URL under it is this one turn's: the frame
   * stays and its pane is swapped. `null` for a page that is its own leaf.
   */
  readonly host: string | null;
}

/** What the merchant said to the assistant — a turn on the right. */
export interface StreamSaidTurn {
  readonly kind: "said";
  readonly id: string;
  /** The chat session's own entry id — what an update is matched on. */
  readonly entryId: string;
  readonly text: string;
  readonly attachments: readonly ChatAttachmentView[];
  /** What the message carried: the "@" tokens in its words, and what stood when it was sent. */
  readonly context: ChatMessageContext;
  /** Epoch ms. */
  readonly at: number;
  /** Where it went when a workplace beside the conversation runs it; `null` when it is answered here. */
  readonly handoff: ChatHandoff | null;
  /** The member of the team who wrote it. */
  readonly byMemberId?: string | null;
  /** The pictures it was sent with. */
  readonly pictures?: readonly {
    readonly id: string;
    readonly kind: string;
    readonly bytes: number;
  }[];
}

/** Where a tool call stands: in flight, back, back with an error, or cut off by the turn's end. */
export type StreamToolStatus = "running" | "done" | "failed" | "unfinished";

/** What a tool was asked, or what came back from it, as plain text. */
export interface StreamToolText {
  readonly text: string;
  /** Only its beginning is kept. */
  readonly isCut: boolean;
}

/**
 * One tool the answer called, as the stream keeps it: its words in every state it can reach, one
 * line of what it was called with, and what was asked and what came back — never its raw name.
 */
export interface StreamToolLine {
  readonly kind: "tool";
  readonly entryId: string;
  /** The call's own id on the wire — what its result is matched by. */
  readonly toolId: string;
  /** The delegated lane that made the call, or `null` for the assistant's own. */
  readonly lane: string | null;
  readonly words: ToolWords;
  /** One line of what it was called with, or `null`. */
  readonly detail: string | null;
  /** What it does once it came back well; absent on a step that only looks. */
  readonly acts?: ToolReach;
  readonly status: StreamToolStatus;
  /** What it did, one by one, when it did several things at once. */
  readonly parts?: readonly {
    readonly words: ToolWords;
    readonly detail: string | null;
  }[];
  /** What was asked; absent or `null` while that is not known. */
  readonly asked?: StreamToolText | null;
  /** What came back; absent or `null` while nothing did. */
  readonly came?: StreamToolText | null;
}

/** A block of markdown the assistant wrote. */
export interface StreamTextLine {
  readonly kind: "text";
  readonly entryId: string;
  readonly text: string;
  /** It says that something went wrong with the reply. */
  readonly trouble?: true;
  /** It is still being written. */
  readonly isGrowing?: true;
}

/**
 * A quiet line between the others: what was written is taken back, the answer begins anew,
 * something came that is not known, or the answer came to its end.
 */
export interface StreamQuietLine {
  readonly kind: "quiet";
  readonly entryId: string;
  readonly says: "taken-back" | "anew" | "unknown" | "end";
  /** The sentence of an end; `null` for the three others. */
  readonly text: string | null;
}

/** A version of the shop that did not work. */
export interface StreamCrash {
  /** The version that did not work and was left. */
  readonly leftVersion: number;
  /** The version the shop runs instead. */
  readonly liveVersion: number;
  readonly stillBroken: boolean;
  /** How far its repair is. */
  readonly state: "working" | "repaired" | "given_up" | "left" | "unknown";
  /** The code of how the repair ended; `null` when there is none. */
  readonly endCode: string | null;
}

/** A version of the shop that did not work, as a line of the answer. */
export interface StreamCrashLine {
  readonly kind: "crash";
  readonly entryId: string;
  readonly crash: StreamCrash;
  /** Epoch ms. */
  readonly at: number;
}

/**
 * One line of an answer, in the order the assistant produced them: a block of
 * markdown it wrote, a tool it called, a quiet line, or a version of the shop
 * that did not work. `entryId` is the chat session's own entry id.
 */
export type StreamAnswerLine =
  StreamTextLine | StreamToolLine | StreamQuietLine | StreamCrashLine;

/**
 * What an answer draws, in order: a block of prose, the tools called between two other blocks as
 * one row, a quiet line, or a version of the shop that did not work.
 */
export type StreamAnswerBlock =
  | {
      readonly kind: "prose";
      readonly key: string;
      readonly text: string;
      /** It is still being written. */
      readonly isGrowing?: true;
    }
  | {
      readonly kind: "tools";
      readonly key: string;
      readonly steps: readonly StreamToolLine[];
    }
  | {
      readonly kind: "quiet";
      readonly key: string;
      readonly says: StreamQuietLine["says"];
      readonly text: string | null;
    }
  | {
      readonly kind: "crash";
      readonly key: string;
      readonly crash: StreamCrash;
      /** Epoch ms. */
      readonly at: number;
    };

/** What the assistant answered — a turn on the left, growing while it streams. */
export interface StreamAnswerTurn {
  readonly kind: "answer";
  readonly id: string;
  /** What it wrote and ran so far — empty while the first line is on its way. */
  readonly lines: readonly StreamAnswerLine[];
  /** Epoch ms — when the answer began. */
  readonly at: number;
  /** Still being written. */
  readonly pending: boolean;
  /** It stands above the first line while older ones are read. */
  readonly isOlder?: true;
}

export type StreamTurn = StreamPageTurn | StreamSaidTurn | StreamAnswerTurn;

/** A turn of the conversation proper — said or answered, never a page. */
export type StreamChatTurn = StreamSaidTurn | StreamAnswerTurn;

/**
 * THE STREAM — one browser session's conversation in one scope.
 *
 * Three cursors, never one: `mounted` is where the last navigation landed,
 * `view` is the turn most in view, `address` is the turn whose URL the browser
 * shows. They part whenever the reader scrolls (view moves alone) and for the
 * instant between a landing and its location write.
 */
export interface StreamState {
  /** This stream's id — the prefix of every turn id; `''` while no stream is running. */
  readonly stream: string;
  /** `<channel selection id>|<app mode>` — a landing in another scope starts a fresh stream. */
  readonly scope: string;
  /** How many turn ids this stream has minted. */
  readonly minted: number;
  readonly turns: readonly StreamTurn[];
  readonly mounted: string | null;
  readonly view: string | null;
  readonly address: string | null;
  /** Page turns holding unsaved input — always live, never dropped. */
  readonly held: readonly string[];
  /**
   * Page turns whose drawn page the merchant typed into, chose in or ticked —
   * kept drawn wherever the column stands, so scrolling never throws their input
   * away. A turn leaves the list when its page says that all of it is stored
   * ({@link StreamTurnContext.settled}) or is destroyed for another reason: a
   * navigation to another page of its family, a redraw, their own choice to draw
   * another page of the family instead.
   */
  readonly touched: readonly string[];
}

/** Whether a page turn's page is drawn, or stands as a shimmer of its height. */
export type TurnLiveness = "live" | "unmounted";

/** What a frame read off its drawn page. */
export interface TurnReading {
  readonly title: string;
  readonly trail: string;
  readonly height: number;
}

/**
 * The rule by which the menu goes by itself over a canvas: the countdown runs, the pointer or the
 * keyboard holds the plate, one of its menus is open, or there is nothing to close.
 */
export type NavAutoCloseState = "armed" | "held" | "suspended" | "idle";

/** How a navigation began. */
export type StreamNavigationTrigger = "imperative" | "popstate" | "hashchange";

/** One navigation, as the classification reads it at its start. */
export interface StreamNavigation {
  /** The URL the navigation asks for — the conversation's page. */
  readonly url: string;
  readonly trigger: StreamNavigationTrigger;
  /** The navigation replaces the current history entry. */
  readonly replaceUrl: boolean;
  /** An assistant's answer opened the page (`state.fcAnswer`). */
  readonly answer: boolean;
  /** The turn the restored history entry is stamped with (`state.fcTurn`), if any. */
  readonly restoredTurn: string | null;
}

/**
 * What a navigation does to the conversation:
 *
 * - `append` — a new turn at the foot;
 * - `in-place` — the mounted turn takes the URL: re-bound when only the query
 *   or the fragment moved, drawn afresh when its path did;
 * - `walk` — the column goes to a turn that already exists;
 * - `none` — the URL names no page; the column shows what it has.
 */
export type StreamVerdict =
  | { readonly kind: "append" }
  | { readonly kind: "in-place" }
  | { readonly kind: "walk"; readonly turnId: string }
  | { readonly kind: "none" };

/** How a routed page is framed: a turn of the stream. */
export type StreamPageFrame = "turn";

/** What the landed address says about its page. */
export interface StreamPageFacts {
  /** A page stands under the shell — `false` on a shell's bare URL. */
  readonly hasPage: boolean;
  readonly frame: StreamPageFrame;
  readonly family: string | null;
  /** The page's own path when it hosts panes of its own; else `null`. */
  readonly host: string | null;
}

/**
 * Why the column moves.
 *
 * To a PAGE turn, whose line goes to the column's top:
 *
 * - `page` — the turn was opened or walked to: a glide, and the page is greeted
 *   (its heading focused, its title announced);
 * - `scroll` — the page already mounted was opened again from elsewhere in the
 *   column: the same glide, without the greeting;
 * - `restore` — a cold landing: at once.
 *
 * To the column's END, for a chat line:
 *
 * - `end` — the merchant said something: their own line is always gone to;
 * - `reply` — the assistant's line arrived: followed while the reader stands
 *   at the end, and left where they are — with the "New reply" pill — when they
 *   scrolled away.
 */
export type StreamArrivalKind = "page" | "scroll" | "restore" | "end" | "reply";

/** One move of the column, announced by the store and carried out by the feed. */
export interface StreamArrival {
  /** Rises by one per arrival — how the feed tells a new one from one it handled. */
  readonly seq: number;
  /** The turn the column goes to — a page turn, or the chat line at the foot. */
  readonly turnId: string;
  readonly kind: StreamArrivalKind;
  /** The turn plays the arrival motion — a newly appended one. */
  readonly enter: boolean;
}

/** The merchant's line, as the chat session minted it. */
export type StreamSaidLine = Pick<
  StreamSaidTurn,
  "entryId" | "text" | "attachments" | "context" | "at"
>;

/** The navigation in flight as the stream's shell arrived, and the URL the conversation started on. */
export interface StreamOpening {
  /** The navigation's own number. */
  readonly id: number;
  readonly url: string;
}

/** A navigation in flight, as it is carried from its start to its end. */
export interface PendingStreamNavigation {
  /** The navigation's own number. */
  readonly id: number;
  readonly navigation: StreamNavigation;
  /** The navigation will write the browser's entry (it does not skip the location change). */
  readonly writesLocation: boolean;
  /** What it does to the conversation — `null` until its page is recognized. */
  readonly verdict: StreamVerdict | null;
}

/** A navigation that landed under the shell, as the store applies it. */
export interface StreamLanding {
  /** What the navigation does to the conversation, the landed page's facts applied. */
  readonly verdict: StreamVerdict;
  /** The conversation's page the navigation landed on, redirects applied. */
  readonly url: string;
  readonly facts: StreamPageFacts;
  /** The scope the landing happened in — another one than the stream's starts a fresh stream. */
  readonly scope: string;
  /** The navigation wrote the browser's entry (it did not skip the location change). */
  readonly wroteLocation: boolean;
}

/** One page turn's frame, as the feed's arrival handling reads it. */
export interface StreamFrameHandle {
  /** The turn the frame draws. */
  turnId(): string;
  /** The turn's own box. */
  article(): HTMLElement;
  /** The drawn page's heading element; `null` while the page draws none. */
  heading(): HTMLElement | null;
  /** The line before the turn's page; `null` when it draws none. */
  leadLine(): HTMLElement | null;
  /** The line after the turn's page; `null` when it draws none. */
  trailLine(): HTMLElement | null;
  /** What the turn is called. */
  label(): string;
}

/** One entry of the feed, in the order it is read — `position` is 1-based among all entries. */
export type StreamEntry =
  | {
      readonly kind: "page";
      readonly id: string;
      readonly position: number;
      readonly turn: StreamPageTurn;
    }
  | {
      readonly kind: "bubble";
      readonly id: string;
      readonly position: number;
      readonly turn: StreamChatTurn;
    };

/** What a turn's page reads about its own turn. */
export interface StreamTurnContext {
  /** The turn's id. */
  readonly id: string;
  /** The turn is the one most in view. */
  readonly inView: boolean;
  /**
   * The turn stands in or within one column-height of the view — what a
   * page's poller runs behind.
   */
  readonly near: boolean;
  /** The turn is the one whose URL the browser shows. */
  readonly isAddress: boolean;
  /**
   * The turn's compact title pill stands at the column's top (the page's own
   * title is scrolled above it): the line the page's sticky bars pin to is the
   * pill row's bottom edge, and a bar that measures its pin line reads it again.
   */
  readonly titlePinned: boolean;
  /** The turn's own box — what a query for one of the page's elements is scoped to. */
  element(): HTMLElement;
  /**
   * The page became `url`'s without a navigation (a create form whose record
   * now exists): the turn is `url`'s from now on, its page kept. The stream
   * rewrites the browser's entry when — and only when — it is this turn's;
   * the page never writes it itself.
   */
  adoptUrl(url: string): void;
  /**
   * Everything typed into the page is stored, or was given up on the page
   * itself: from here to the next edit it keeps no other page of its family
   * waiting.
   */
  settled(): void;
}

/** A turn's leave check: resolves `true` when its page may be destroyed. */
export type StreamLeaveCheck = () => Promise<boolean>;
