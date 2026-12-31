import type { ChatAttachmentView } from "./chat-attachment.types.ts";
import type { ChatMessageContext } from "./chat-context.types.ts";

/**
 * Why a queued message is NOT going out by itself any more:
 *
 * - `stopped` — the merchant stopped the reply it waited behind;
 * - `broken` — that reply did not finish (a failed turn, a cut stream);
 * - `busy` — the conversation was answering something else — another tab's
 *   message, a reply the assistant resumed — both times this one was sent;
 * - `offline` — the assistant became unreachable;
 * - `restored` — the page was reloaded while it waited;
 * - `refused` — the assistant refused a queued message when its turn came (an
 *   attachment it could not take): that message, and every one behind it.
 *
 * A parked message leaves the queue only by the merchant's own hand: they send
 * what is queued, or remove it.
 */
export type ChatOutboxPark =
  "stopped" | "broken" | "busy" | "offline" | "restored" | "refused";

/**
 * One message the merchant sent that has not been said in the conversation
 * yet: its text, the media it carries (the ids for the wire, the views for the
 * bubble it becomes), what stood beside it WHEN THEY SENT IT ({@link context} —
 * a message that waits is read with the page they wrote it on, not the one in
 * view when its turn comes), when it was queued, and whether it still goes
 * out by itself ({@link parked} `null` = waiting its turn).
 */
export interface ChatOutboxItem {
  readonly id: string;
  readonly text: string;
  readonly context: ChatMessageContext;
  readonly assetIds: readonly string[];
  readonly attachments: readonly ChatAttachmentView[];
  readonly queuedAt: number;
  readonly parked: ChatOutboxPark | null;
  /**
   * The message was on its way when the page went (a reload between the
   * request and its first event) and the conversation's durable transcript
   * does not show it: it may have reached the assistant all the same, and the
   * queue says so instead of sending it a second time by itself.
   */
  readonly unconfirmed: boolean;
}

/**
 * The ONE message being delivered: taken off the queue, on the wire, not yet
 * confirmed by an event of its own turn. {@link wire} is the exact `message`
 * string of the request — what the durable transcript will hold as the user
 * row — and {@link mark} the newest agent event the page had seen when the
 * message left the queue: together they let a reload tell whether the request
 * arrived, also when the merchant's message before it read the same.
 */
export interface ChatOutboxSending {
  readonly item: ChatOutboxItem;
  readonly wire: string;
  /** The highest agent `eventId` seen before this message left the queue. */
  readonly mark: number;
  /**
   * The server's last word on this message was a refusal to take it NOW — the
   * workspace was busy — and no request for it is open: it waits here for the
   * workspace, and it certainly did not arrive.
   */
  readonly held: boolean;
}

/**
 * A message as the queue's tray lists it: one that is queued, or — `held` —
 * the one on its way that waits for the workspace. Both are the merchant's to
 * take back.
 */
export interface ChatQueueRow extends ChatOutboxItem {
  readonly held: boolean;
}

/** What the tab keeps of the queue — it NAMES the conversation it belongs to. */
export interface ChatOutboxRecord {
  readonly v: 3;
  readonly session: string;
  readonly items: readonly ChatOutboxItem[];
  readonly sending: ChatOutboxSending | null;
}

/**
 * How a turn ended, as far as the queue is concerned:
 *
 * - `complete` — the reply finished; the next message may go;
 * - `stopped` — the reply was interrupted — by the merchant's Stop, another
 *   tab's, or the conversation being torn down;
 * - `refused-running` — the turn never started: another one was running in
 *   this conversation (another tab, or the server resuming a paused reply);
 * - `broken` — anything else: failed, cut off, or no ending at all.
 */
export type ChatTurnEnding =
  "complete" | "stopped" | "refused-running" | "broken";

/**
 * How a reply that is heard in this page comes to its end. `left`: nobody hears how it ends, for the
 * conversation it belonged to was left or closed, or the message behind it was never taken.
 */
export type ChatReplyEnding =
  Exclude<ChatTurnEnding, "refused-running"> | "left";
