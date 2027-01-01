/** What a conversation asks the engine for. Each call that fails throws a `DataFault`. */
export interface Chats {
  /** One page of the conversations in one state, the newest activity first. The first page is 1. */
  list(
    ask: {
      readonly state: Thread["state"];
      readonly page: number;
      readonly size: number;
    },
    signal: AbortSignal,
  ): Promise<ThreadList>;
  /** Makes a conversation under this id. Sent again with the same id it makes nothing twice. */
  create(id: string): Promise<Thread>;
  /** Puts a conversation aside: it can be read and deleted, and takes no message. There is no way back. Sent again it changes nothing. */
  archive(id: string): Promise<Thread>;
  /** Deletes a conversation for good. One that is gone already fails with the code `chat.not_found`. */
  remove(id: string): Promise<void>;
  /** From the next message on the assistant reads nothing of what was said before. */
  beginAnew(id: string): Promise<Thread>;
  /** At most `size` rows whose place is below `before`, the newest first. Without `before` those that wait come first. */
  rows(
    threadId: string,
    ask: { readonly before: number | null; readonly size: number },
    signal: AbortSignal,
  ): Promise<readonly Row[]>;
  /** Sends a message. Sent again with the same id it arrives once. */
  send(
    message: OutgoingMessage,
  ): Promise<{ readonly row: Row; readonly run: Run }>;
  picture(id: string, signal: AbortSignal): Promise<PictureBytes>;
  /** Hears what happens in a conversation until `signal` ends, and ends then. It comes back by itself after a break. An end that is final is thrown. */
  follow(
    threadId: string,
    into: FollowInto,
    signal: AbortSignal,
  ): Promise<void>;
  /** Stops the work on a message, or takes one back that waits. Sent again it changes nothing. */
  stop(runId: string): Promise<Run>;
}

/** Where `follow` tells what it hears. */
export interface FollowInto {
  /** The highest place the page has. It is asked anew each time the connection is opened; null: begin from now. */
  place(): number | null;
  news(news: News): void;
  /** Whether the connection stands. */
  standing(how: "following" | "waiting"): void;
}

/** One conversation of the shop with the assistant. */
export interface Thread {
  readonly id: string;
  /** Empty until something was said. */
  readonly title: string;
  readonly state: "open" | "archived";
  /** Who made it, as `Person.id`; null where no person did. */
  readonly byMemberId: string | null;
  /** When something was said in it last, or when it was made. */
  readonly at: Date;
}

export interface ThreadList {
  readonly threads: readonly Thread[];
  /** How many there are in the asked state, on every page together. */
  readonly total: number;
}

/** The work on one message. */
export interface Run {
  readonly id: string;
  /** The number of its newest try. */
  readonly attempt: number;
  /** The message that asked for it; null where none did. */
  readonly messageId: string | null;
  readonly state:
    | "waiting"
    | "working"
    | "stopping"
    | "done"
    | "failed"
    | "stopped"
    | "unknown";
  /** Why it ended; null while it has not ended and where nothing is to be said. */
  readonly endCode: string | null;
  readonly endAt: Date | null;
}

/** One thing that was said or done in a conversation. */
export interface Row {
  readonly id: string;
  /** `person` wrote it, `text` is the assistant's, `call` is a use of a tool and `result` what came back. */
  readonly kind: "person" | "text" | "call" | "result" | "crash" | "unknown";
  /** Its place in the conversation, from 1. It never changes. Null while a message waits. */
  readonly place: number | null;
  readonly text: string;
  /** Only the beginning of the text is here. */
  readonly cut: boolean;
  readonly tool: string | null;
  /** What joins a call and its result: both have the same. */
  readonly callId: string | null;
  /** The tool answered with an error. */
  readonly failed: boolean;
  /** The assistant was stopped while it wrote this. */
  readonly stopped: boolean;
  /** The person took the message back before its turn. */
  readonly takenBack: boolean;
  /** Who wrote it, as `Person.id`; null for everything that no person wrote. */
  readonly byMemberId: string | null;
  readonly runId: string | null;
  /** How the work on this message ended. */
  readonly runEnd: {
    readonly state: Run["state"];
    readonly code: string | null;
  } | null;
  readonly pictures: readonly {
    readonly id: string;
    readonly kind: string;
    readonly bytes: number;
  }[];
  readonly crash: Crash | null;
  readonly at: Date;
}

/** A version of the shop that did not work. */
export interface Crash {
  readonly app: "dashboard" | "storefront" | "unknown";
  readonly page: string;
  readonly errorId: string;
  readonly leftVersion: number;
  readonly liveVersion: number;
  readonly stillBroken: boolean;
  readonly state: "working" | "repaired" | "given_up" | "left" | "unknown";
  readonly endCode: string | null;
}

/** For what the first waiting message waits. */
export type Wait = "none" | "other-run" | "workspace";

/** A piece of a part that is still being written. */
export interface WordsTold {
  readonly runId: string;
  readonly attempt: number;
  readonly part: number;
  readonly kind: "text" | "call";
  /** Where in the part the piece begins, counted as `length` counts. */
  readonly start: number;
  readonly text: string;
  /** It is everything of the part so far, from its first letter on. */
  readonly whole: boolean;
  /** The name of the tool, for a call. A call comes with its name and no text. */
  readonly tool: string | null;
}

/** What `follow` tells. `lastPlace` is the highest place in the conversation at that moment. */
export type News =
  | {
      /** How the conversation stands. It takes the place of the one before, whole. */
      readonly kind: "standing";
      readonly lastPlace: number;
      readonly thread: Thread;
      /** The run that has its turn. */
      readonly working: Run | null;
      /** The run that ended last. */
      readonly last: Run | null;
      readonly wait: Wait;
      readonly waiting: readonly Row[];
      /** How many requests of the shop come before the first waiting message. */
      readonly earlier: number;
      /** The assistant reads only what stands behind this place; 0 for everything. */
      readonly anewAfter: number;
    }
  /** `finishedPart` is the number of the part that this row is; 0 for every other row. */
  | {
      readonly kind: "row";
      readonly lastPlace: number;
      readonly row: Row;
      readonly finishedPart: number;
    }
  | {
      readonly kind: "words";
      readonly lastPlace: number;
      readonly words: WordsTold;
    }
  /** The connection stands, and nothing happened. */
  | { readonly kind: "sign"; readonly lastPlace: number }
  /** The engine is newer than this page. */
  | { readonly kind: "unknown" };

export interface OutgoingMessage {
  readonly id: string;
  readonly threadId: string;
  readonly text: string;
  readonly pictures: readonly OutgoingPicture[];
  readonly origin: Origin;
}

export interface OutgoingPicture {
  readonly kind: string;
  readonly bytes: Uint8Array;
}

/** Where the person stood when they sent it. */
export interface Origin {
  readonly path: string | null;
  readonly liveVersion: number | null;
}

export interface PictureBytes {
  readonly kind: string;
  readonly bytes: Uint8Array;
}
