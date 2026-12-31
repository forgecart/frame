import type { EditorMark } from "./editor-mark.types.ts";

/**
 * WHAT A MESSAGE CARRIES BESIDE ITS WORDS — the things the merchant was
 * looking at when they sent it (the page in view, what they selected on it, the
 * field they were in) and the records they named with "@". The assistant reads
 * them with the message; the said turn shows them under the bubble.
 */

/**
 * What a reference points at: the page in view, a page of the storefront on the
 * canvas beside it, a selection, or the field the caret is in.
 */
export type ChatContextReferenceKind =
  "page" | "storefront" | "selection" | "focus";

/** One thing the assistant reads with the next message. */
export interface ChatContextReference {
  readonly kind: ChatContextReferenceKind;
  /** What it is called: the page's title, the selected thing's name, the field's label. */
  readonly label: string;
  /** What narrows it — `3 selected`, `line 12`; `null` when the label says it all. */
  readonly detail: string | null;
  /** The address of the page it stands on. */
  readonly route: string;
  /** The source file that draws it, for what is on the storefront; `null` for all else, and while it is not known. */
  readonly file: string | null;
  readonly icon: string;
  /** The sign it wears on the canvas beside the chat; only what is selected there has one. */
  readonly mark?: EditorMark;
  /** The records it names, by the ids the page gives them — the ticked rows of a list; none otherwise. */
  readonly ids: readonly string[];
}

/** What "@" can name. */
export type ChatMentionKind = "customer" | "product" | "facet" | "page";

/** The titled runs of the "@" list, in the order it draws them. */
export type ChatMentionGroupKey = "customers" | "products" | "facets" | "pages";

/** A record or a page named with "@". */
export interface ChatMention {
  readonly kind: ChatMentionKind;
  /** The record's id; a page's address. */
  readonly id: string;
  /** What the token reads behind its "@". */
  readonly label: string;
  /** The small words at the row's right: an e-mail, a slug, a code, where a page lives. */
  readonly sub: string;
  /** Where the record opens in the dashboard. */
  readonly url: string;
  readonly icon: string;
}

/** A mention standing in a text: the range `[start, end)` reads `@<label>`. */
export interface ChatMentionToken {
  readonly mention: ChatMention;
  readonly start: number;
  readonly end: number;
}

/** The "@" the caret stands behind, and the words typed after it. */
export interface ChatMentionTrigger {
  /** Where the "@" stands in the box. */
  readonly start: number;
  /** Where the caret stands. */
  readonly end: number;
  readonly query: string;
}

/** One titled run of the "@" list's rows. */
export interface ChatMentionGroup {
  readonly key: ChatMentionGroupKey;
  readonly label: string;
  readonly mentions: readonly ChatMention[];
  /** The position of the group's first row among all the rows. */
  readonly offset: number;
}

/** A rewrite of the box that moves its tokens with it. */
export interface ChatMentionEdit {
  readonly text: string;
  readonly caret: number;
  readonly tokens: readonly ChatMentionToken[];
}

/** A stretch `[start, end)` of a text: the caret when both are one place, else what is selected. */
export interface ChatMentionRange {
  readonly start: number;
  readonly end: number;
}

/** How far a delete key reaches: one character, or — held with Ctrl or Alt — one word. */
export type ChatMentionReach = "character" | "word";

/** A run of a text: plain words, or one token. */
export interface ChatMentionSegment {
  readonly text: string;
  readonly token: ChatMentionToken | null;
}

/** Every row "@" could list for one term, by group, before the list ranks and cuts them. */
export type ChatMentionRows = Readonly<
  Record<ChatMentionGroupKey, readonly ChatMention[]>
>;

/** Why a group lists no rows of its own: its read did not answer, or this role may not read it. */
export type ChatMentionGap = "failed" | "closed";

/** The groups that list nothing for a reason other than "no match", and the reason. */
export type ChatMentionGaps = Readonly<
  Partial<Record<ChatMentionGroupKey, ChatMentionGap>>
>;

/**
 * What a search has answered so far: for every group whose read has landed,
 * its rows — or why it has none. A group it does not name yet is still out.
 */
export type ChatMentionResults = Readonly<
  Partial<Record<ChatMentionGroupKey, readonly ChatMention[] | ChatMentionGap>>
>;

/** What a read of a list is narrowed by: for a field of its records, what must hold of it. */
export type ChatMentionListFilter = Readonly<Record<string, unknown>>;

/** Where a composer's "@" reads its rows from. */
export interface ChatMentionSearch {
  /**
   * The rows for `term`, answered group by group as each read lands: the first
   * answer comes at once with what needs no read, the last names every group.
   */
  search(term: string): AsyncIterable<ChatMentionResults>;
}

/**
 * What one message carries: the references that stood when it was sent, and
 * the mentions in its words — each token's range is into the SENT text.
 */
export interface ChatMessageContext {
  readonly references: readonly ChatContextReference[];
  readonly mentions: readonly ChatMentionToken[];
}

/** A message as the conversation keeps it: the merchant's own words, and what they carried. */
export interface ChatMessageParts {
  readonly text: string;
  readonly context: ChatMessageContext;
}

/** What a read of the page found under a press or a focus. */
export interface ChatContextReading {
  readonly label: string;
  readonly detail: string | null;
  readonly icon: string;
}

/**
 * Where a page holds a set of things that can be selected — what a later read
 * asks again: a table's tick column, a box of like things, or one thing alone.
 */
export type ChatContextSelectionSource =
  | {
      readonly kind: "rows";
      readonly table: HTMLTableElement;
      readonly column: number;
    }
  | {
      readonly kind: "set";
      readonly holder: HTMLElement;
      readonly members: string;
    }
  | { readonly kind: "one"; readonly item: HTMLElement };

/** A read of what a page holds pressed: the set it belongs to, and how many of the set are on. */
export interface ChatContextPressReading extends ChatContextReading {
  /** The set the pressed thing belongs to — two reads of one set name the same string. */
  readonly set: string;
  readonly count: number;
  /** The ids the page gives the things that are on; none unless every one of them has one. */
  readonly ids: readonly string[];
  /** Where the set stands on the page. */
  readonly source: ChatContextSelectionSource;
}

/** A message that carries nothing beside its words. */
export const NO_CHAT_CONTEXT: ChatMessageContext = {
  references: [],
  mentions: [],
};
