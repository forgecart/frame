import type { ChatMessageContext } from "./chat-context.types.ts";

/** What the shop keeps of a file: as much of it as a message shows. */
export interface ChatAsset {
  readonly id: string;
  readonly name: string;
  readonly type: "IMAGE" | "VIDEO" | "BINARY";
  readonly mimeType: string;
  readonly source: string;
  readonly preview: string;
}

/**
 * One attachment as the transcript renders it — the strip's view model.
 * Sourced two ways: a settled {@link ChatAsset} for the optimistic user bubble
 * the composer appends the moment a turn is sent, and a durable row's ref plus
 * its LIVE asset for backfilled rows. The ref fields (`assetId`, `type`,
 * `name`) are the persisted snapshot and survive the asset; the URL / mime fields are null once the asset was deleted,
 * which the strip renders as a muted "removed" chip.
 */
export type ChatAttachmentView = Pick<ChatAsset, "type" | "name"> & {
  readonly assetId: ChatAsset["id"];
  readonly preview: ChatAsset["preview"] | null;
  readonly source: ChatAsset["source"] | null;
  readonly mimeType: ChatAsset["mimeType"] | null;
};

/**
 * What the composer emits on submit: the trimmed draft plus the SETTLED
 * assets of its chips (an `error` chip is never emitted). Mounts derive the
 * wire's `assetIds` from it and the optimistic bubble's views — the stream
 * never echoes the user turn, so ids alone could not render the thumbnail
 * before the turn completes. {@link context} is what the message carries
 * beside its words: the composer names the "@" tokens of the draft, and a
 * mount that shows what the assistant reads adds those references.
 */
export interface ChatComposerSubmission {
  readonly text: string;
  readonly attachments: readonly ChatAsset[];
  readonly context: ChatMessageContext;
}

/** A chip's upload state — the composer's own projection of the shared queue's item. */
export type ComposerAttachmentStatus = "uploading" | "done" | "error";

/**
 * One chip in the composer's strip. `key` is its identity in the list; the settle
 * match against the shared upload queue is by {@link file} identity — the
 * composer hands its File objects to the queue, and the queue's items carry
 * those same references back.
 */
export interface ComposerAttachment {
  readonly key: string;
  readonly file: File;
  readonly status: ComposerAttachmentStatus;
  /** The created asset once the chip settled `done`; null while uploading or after an error. */
  readonly asset: ChatAsset | null;
}

/**
 * A send the workspace refused with `AGENT_WORKSPACE_BUSY`, retained until the
 * shared busy state fires the retry: the ALREADY-COMPOSED message text and
 * the asset ids to re-send with it, so the retry re-drives the identical
 * wire input.
 */
export interface PendingChatSend {
  readonly message: string;
  readonly assetIds: readonly string[];
}

/**
 * The dock's queued send: {@link PendingChatSend} plus the id of the
 * optimistic bubble the original send appended, so a refusal answered AFTER
 * a busy retry still finds the bubble to drop (the dock transcript is
 * in-memory only, never re-serialized).
 */
export interface DockPendingSend extends PendingChatSend {
  readonly entryId: string;
}

/**
 * Client-side admission caps, in LOCKSTEP with the server's own limits.
 * They are mirrored here; the server stays authoritative — a batch outside
 * them is refused BEFORE any upload so the user never pays a roundtrip for a
 * request the server would reject.
 */
export const ChatAttachmentLimit = {
  MAX_COUNT: 10,
  MAX_FILE_BYTES: 20_000_000,
} as const;

/** The file-dialog filter and the admission rule's kind test: images and videos only. */
export const CHAT_ATTACHMENT_ACCEPT = "image/*,video/*";

/**
 * The composer's own pre-check notices — literal English strings (no error
 * code exists for a refusal the server never sees). `DIRECT_COMMAND` mirrors
 * the server's `CONVERSATION_ATTACHMENT_ON_DIRECT_COMMAND`: a `!` shell command cannot
 * consume an attachment, so the composer refuses the combination locally and
 * the dashboard never pays the roundtrip.
 */
export const ChatAttachmentNotice = {
  TOO_MANY: "A message can carry at most 10 attachments.",
  TOO_LARGE: "Each attachment must be 20 MB or smaller.",
  UNSUPPORTED: "Only images and videos can be attached.",
  DIRECT_COMMAND: "Attachments cannot be sent with a ! command.",
  /**
   * The upload STREAM itself failed, as opposed to one file settling with an
   * `error` status: without this the composer's chips would spin forever on a
   * batch that will never settle.
   */
  UPLOAD_FAILED: "Attachment upload failed. Please try again.",
} as const;
export type ChatAttachmentNotice =
  (typeof ChatAttachmentNotice)[keyof typeof ChatAttachmentNotice];

/**
 * The server's pre-side-effect refusals of a send: a HEALTHY backend said no
 * to THIS turn (an unknown or deleted asset, too many attachments, an
 * attachment on a `!` command) before healing, binding or calling the agent.
 * Both send surfaces fold them as a user notice — toast / bubble alert with
 * the optimistic bubble removed — never as offline (dock) and never as an
 * orphaned bubble (threads).
 */
export const CHAT_TURN_REFUSAL_CODES: ReadonlySet<string> = new Set<string>([
  "ASSET_NOT_FOUND",
  "CONVERSATION_ATTACHMENT_LIMIT_EXCEEDED",
  "CONVERSATION_ATTACHMENT_ON_DIRECT_COMMAND",
]);
