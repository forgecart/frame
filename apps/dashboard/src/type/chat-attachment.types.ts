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
