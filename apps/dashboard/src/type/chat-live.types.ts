import type { ChatReplyEnding } from "./chat-outbox.types.ts";
import type {
  StreamAnswerLine,
  StreamSaidLine,
} from "./stream/stream.types.ts";

/**
 * How the merchant's line came to be said: they just sent it (`typed`), or it
 * waited behind a reply and had its turn by itself (`queued`). A surface
 * follows a typed line; one that sent itself is only announced.
 */
export type ChatSaidOrigin = "typed" | "queued";

/**
 * What is HEARD of the conversation in this page-load: the merchant's own line
 * (`said`), one line of the reply (`answered`: a text, also while it is still
 * being written, or a tool it called, in flight), that call's result coming
 * back (`resolved`), the merchant's line taken back because the message was
 * never taken (`withdrawn`), or a turn's end (`ended`: whatever was being
 * written is settled and a call still out never came back).
 */
export type ChatLiveChange =
  | {
      readonly kind: "said";
      readonly line: StreamSaidLine;
      readonly origin: ChatSaidOrigin;
    }
  /** `at` is in epoch ms. A text that grows comes again with the same `entryId`, each time all of it so far. */
  | {
      readonly kind: "answered";
      readonly line: StreamAnswerLine;
      readonly at: number;
    }
  /** The earliest call of this id that is still in flight came back. */
  | {
      readonly kind: "resolved";
      readonly toolId: string;
      readonly failed: boolean;
    }
  | { readonly kind: "withdrawn"; readonly entryId: string }
  | { readonly kind: "ended"; readonly ending: ChatReplyEnding };
