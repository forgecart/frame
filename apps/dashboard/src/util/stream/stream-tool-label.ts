import { fileInWords } from "./stream-file-words.ts";
import { joinWords, splitWords } from "./stream-name-words.ts";

/** What a step reads in each of its four states, and the icon of its rail. */
export interface ToolWords {
  /** In flight — drawn with a trailing ellipsis. */
  readonly running: string;
  readonly done: string;
  readonly failed: string;
  readonly unfinished: string;
  /** The rail icon of a step that ended well — a full class literal. */
  readonly icon: string;
}

/**
 * What a call does once it came back well: it changes the shop's site, it changes something else in
 * the shop, or it shows the merchant something on their screen.
 */
export type ToolReach = "site" | "shop" | "screen";

/** One call in words. */
export interface ToolPart {
  readonly words: ToolWords;
  /** One line of what it was called with. */
  readonly detail: string | null;
}

/** A tool call in words: what it says in each of its states, and what it changes. */
export interface ToolLabel extends ToolPart {
  /** What it changes once it came back well. Missing where it changes nothing. */
  readonly acts?: ToolReach;
  /** One for each call, where several were made at once. */
  readonly parts?: readonly ToolPart[];
}

type ToolKind =
  | "find"
  | "list"
  | "read"
  | "view"
  | "check"
  | "add"
  | "edit"
  | "remove"
  | "run"
  | "again"
  | "send"
  | "stop"
  | "undo";

/** A verb as it is conjugated here: its base, its progressive, its past, and the kind that picks its icon. */
type ToolVerb = readonly [
  base: string,
  progressive: string,
  past: string,
  kind: ToolKind,
];

/** A tool with a sentence of its own: its verb, its object, its icon, the field its detail is read from, and what it changes. */
type KnownTool = readonly [
  verb: ToolVerb,
  object: string,
  icon: string,
  detailField: string | null,
  acts?: ToolReach,
];

const KIND_ICONS: Readonly<Record<ToolKind, string>> = {
  find: "lucide--search",
  list: "lucide--list",
  read: "lucide--file-text",
  view: "lucide--eye",
  check: "lucide--circle-check",
  add: "lucide--plus",
  edit: "lucide--pencil",
  remove: "lucide--trash-2",
  run: "lucide--play",
  again: "lucide--refresh-cw",
  send: "lucide--send",
  stop: "lucide--ban",
  undo: "lucide--undo-2",
};

const LOOK_UP: ToolVerb = ["look up", "Looking up", "Looked up", "find"];
const UPDATE: ToolVerb = ["update", "Updating", "Updated", "edit"];
const CHECK: ToolVerb = ["check", "Checking", "Checked", "check"];
const READ: ToolVerb = ["read", "Reading", "Read", "read"];
const SEARCH: ToolVerb = ["search", "Searching", "Searched", "find"];
const START: ToolVerb = ["start", "Starting", "Started", "run"];
const SAVE: ToolVerb = ["save", "Saving", "Saved", "edit"];
const USE: ToolVerb = ["use", "Using", "Used", "run"];
const LIST: ToolVerb = ["list", "Listing", "Listed", "list"];
const REMOVE: ToolVerb = ["remove", "Removing", "Removed", "remove"];
const RUN: ToolVerb = ["run", "Running", "Ran", "run"];
const CHANGE: ToolVerb = ["change", "Changing", "Changed", "edit"];

/** A Map, never an object literal: a name like `constructor` must find nothing. */
const VERBS: ReadonlyMap<string, ToolVerb> = new Map<string, ToolVerb>([
  ["retrieve", LOOK_UP],
  ["get", LOOK_UP],
  ["find", LOOK_UP],
  ["fetch", LOOK_UP],
  ["lookup", LOOK_UP],
  ["query", LOOK_UP],
  ["search", SEARCH],
  ["list", LIST],
  ["read", READ],
  ["tail", READ],
  ["describe", ["describe", "Describing", "Described", "read"]],
  ["preview", ["preview", "Previewing", "Previewed", "view"]],
  ["render", ["render", "Rendering", "Rendered", "view"]],
  ["show", ["show", "Showing", "Showed", "view"]],
  ["validate", CHECK],
  ["check", CHECK],
  ["probe", CHECK],
  ["verify", ["verify", "Verifying", "Verified", "check"]],
  ["estimate", ["estimate", "Estimating", "Estimated", "run"]],
  ["evaluate", ["evaluate", "Evaluating", "Evaluated", "run"]],
  ["create", ["create", "Creating", "Created", "add"]],
  ["add", ["add", "Adding", "Added", "add"]],
  ["register", ["register", "Registering", "Registered", "add"]],
  ["provision", ["provision", "Provisioning", "Provisioned", "add"]],
  ["record", ["record", "Recording", "Recorded", "add"]],
  ["receive", ["receive", "Receiving", "Received", "add"]],
  ["ingest", ["ingest", "Ingesting", "Ingested", "add"]],
  ["enqueue", ["queue", "Queueing", "Queued", "add"]],
  ["update", UPDATE],
  ["transition", UPDATE],
  ["edit", ["edit", "Editing", "Edited", "edit"]],
  ["set", ["set", "Setting", "Set", "edit"]],
  ["unset", ["clear", "Clearing", "Cleared", "edit"]],
  ["change", CHANGE],
  ["adjust", ["adjust", "Adjusting", "Adjusted", "edit"]],
  ["correct", ["correct", "Correcting", "Corrected", "edit"]],
  ["modify", ["modify", "Modifying", "Modified", "edit"]],
  ["upsert", SAVE],
  ["save", SAVE],
  ["write", ["write", "Writing", "Wrote", "edit"]],
  ["map", ["map", "Mapping", "Mapped", "edit"]],
  ["bind", ["bind", "Binding", "Bound", "edit"]],
  ["unbind", ["unbind", "Unbinding", "Unbound", "edit"]],
  ["assign", ["assign", "Assigning", "Assigned", "edit"]],
  ["select", ["select", "Selecting", "Selected", "edit"]],
  ["pin", ["pin", "Pinning", "Pinned", "edit"]],
  ["move", ["move", "Moving", "Moved", "edit"]],
  ["reorder", ["reorder", "Reordering", "Reordered", "edit"]],
  ["replace", ["replace", "Replacing", "Replaced", "edit"]],
  ["split", ["split", "Splitting", "Split", "edit"]],
  ["merge", ["merge", "Merging", "Merged", "edit"]],
  ["apply", ["apply", "Applying", "Applied", "edit"]],
  ["scale", ["scale", "Scaling", "Scaled", "edit"]],
  ["hide", ["hide", "Hiding", "Hid", "edit"]],
  ["unhide", ["unhide", "Unhiding", "Unhid", "edit"]],
  ["relink", ["relink", "Relinking", "Relinked", "edit"]],
  ["hold", ["hold", "Holding", "Held", "edit"]],
  ["release", ["release", "Releasing", "Released", "edit"]],
  ["reserve", ["reserve", "Reserving", "Reserved", "edit"]],
  ["unreserve", ["unreserve", "Unreserving", "Unreserved", "edit"]],
  ["schedule", ["schedule", "Scheduling", "Scheduled", "edit"]],
  ["delete", ["delete", "Deleting", "Deleted", "remove"]],
  ["remove", REMOVE],
  ["clear", ["clear", "Clearing", "Cleared", "remove"]],
  ["archive", ["archive", "Archiving", "Archived", "remove"]],
  ["void", ["void", "Voiding", "Voided", "remove"]],
  ["start", START],
  ["initiate", START],
  ["begin", ["begin", "Beginning", "Began", "run"]],
  ["resume", ["resume", "Resuming", "Resumed", "run"]],
  ["trigger", ["trigger", "Triggering", "Triggered", "run"]],
  ["run", RUN],
  ["deploy", ["deploy", "Deploying", "Deployed", "run"]],
  ["publish", ["publish", "Publishing", "Published", "run"]],
  ["activate", ["activate", "Activating", "Activated", "run"]],
  ["reactivate", ["reactivate", "Reactivating", "Reactivated", "run"]],
  ["enable", ["enable", "Enabling", "Enabled", "run"]],
  ["emit", ["emit", "Emitting", "Emitted", "run"]],
  ["commit", ["commit", "Committing", "Committed", "run"]],
  ["plan", ["plan", "Planning", "Planned", "run"]],
  ["replan", ["replan", "Replanning", "Replanned", "run"]],
  ["connect", ["connect", "Connecting", "Connected", "run"]],
  ["complete", ["complete", "Completing", "Completed", "check"]],
  ["confirm", ["confirm", "Confirming", "Confirmed", "check"]],
  ["approve", ["approve", "Approving", "Approved", "check"]],
  ["accept", ["accept", "Accepting", "Accepted", "check"]],
  ["resolve", ["resolve", "Resolving", "Resolved", "check"]],
  ["settle", ["settle", "Settling", "Settled", "check"]],
  ["lift", ["lift", "Lifting", "Lifted", "check"]],
  ["retry", ["retry", "Retrying", "Retried", "again"]],
  ["refresh", ["refresh", "Refreshing", "Refreshed", "again"]],
  ["recompute", ["recompute", "Recomputing", "Recomputed", "again"]],
  ["reindex", ["reindex", "Reindexing", "Reindexed", "again"]],
  ["renew", ["renew", "Renewing", "Renewed", "again"]],
  ["resend", ["resend", "Resending", "Resent", "again"]],
  ["reset", ["reset", "Resetting", "Reset", "again"]],
  ["recharge", ["recharge", "Recharging", "Recharged", "again"]],
  ["restart", ["restart", "Restarting", "Restarted", "again"]],
  ["send", ["send", "Sending", "Sent", "send"]],
  ["invite", ["invite", "Inviting", "Invited", "send"]],
  ["request", ["request", "Requesting", "Requested", "send"]],
  ["report", ["report", "Reporting", "Reported", "send"]],
  ["respond", ["respond to", "Responding to", "Responded to", "send"]],
  ["cancel", ["cancel", "Cancelling", "Cancelled", "stop"]],
  ["pause", ["pause", "Pausing", "Paused", "stop"]],
  ["disable", ["disable", "Disabling", "Disabled", "stop"]],
  ["deny", ["deny", "Denying", "Denied", "stop"]],
  ["revoke", ["revoke", "Revoking", "Revoked", "stop"]],
  ["dismiss", ["dismiss", "Dismissing", "Dismissed", "stop"]],
  ["close", ["close", "Closing", "Closed", "stop"]],
  ["unpublish", ["unpublish", "Unpublishing", "Unpublished", "stop"]],
  ["disconnect", ["disconnect", "Disconnecting", "Disconnected", "stop"]],
  ["preempt", ["preempt", "Preempting", "Preempted", "stop"]],
  ["withdraw", ["withdraw", "Withdrawing", "Withdrew", "undo"]],
  ["revert", ["revert", "Reverting", "Reverted", "undo"]],
  ["rollback", ["roll back", "Rolling back", "Rolled back", "undo"]],
  ["refund", ["refund", "Refunding", "Refunded", "undo"]],
  ["acknowledge", ["acknowledge", "Acknowledging", "Acknowledged", "check"]],
  ["answer", ["answer", "Answering", "Answered", "send"]],
  ["prepare", ["prepare", "Preparing", "Prepared", "run"]],
  ["restore", ["restore", "Restoring", "Restored", "undo"]],
  ["subscribe", ["subscribe to", "Subscribing to", "Subscribed to", "run"]],
]);

/** Where a thing ends: `GetOrderByCode` looks up an order, `AssignAssetsToChannel` assigns assets. */
const OBJECT_ENDS: ReadonlySet<string> = new Set([
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "into",
  "now",
  "of",
  "on",
  "to",
  "with",
]);

/**
 * What the dashboard's pages call a thing the engine has another word for, the longer words first.
 * The last two take out ACF, the engine's own short name: in front of a word that says what is meant
 * ("ACF entry") it goes, alone it is the custom fields.
 */
const DASHBOARD_WORDS: readonly (readonly [
  engine: RegExp,
  dashboard: string,
])[] = [
  [/\bfacet value(s?)\b/g, "filter value$1"],
  [/\bfacet(s?)\b/g, "product filter$1"],
  [/\bpromotion(s?)\b/g, "discount$1"],
  [/\bexperiment(s?)\b/g, "A/B test$1"],
  [/\bACF field definition(s?)\b/g, "field group$1"],
  [/\bACF (?=\w)/g, ""],
  [/\bACF\b/g, "custom fields"],
];

/** Words that stand for no single thing, so they never have an article. */
const UNCOUNTED: ReadonlySet<string> = new Set([
  "content",
  "data",
  "information",
  "media",
  "stock",
]);

/** What begins with the sound of a vowel: `an upload` and `an SEO report`, but `a user`, `a unit` and `a URL`. */
const VOWEL_SOUND = /^(?:[aeioAEIO]|(?:SEO|SKU|XML)\b|u(?!s|ni))/;

/** The kinds of verb that change nothing, and the verbs of the other kinds that do not either. */
const LOOKING_KINDS: ReadonlySet<ToolKind> = new Set([
  "find",
  "list",
  "read",
  "view",
]);
const LOOKING_VERBS: ReadonlySet<string> = new Set([
  "check",
  "estimate",
  "evaluate",
  "plan",
  "replan",
  "verify",
]);

/** The object of a tool that is said with the file in its field `path`, as it stands where that has no words. */
const A_FILE = "a file";

/** The tools for files, commands and steps. */
const TOOLS: ReadonlyMap<string, KnownTool> = new Map<string, KnownTool>([
  ["read_file", [READ, A_FILE, "lucide--file-text", "path"]],
  ["list_files", [LIST, "files", "lucide--folder-search", "path"]],
  ["search_files", [SEARCH, "the files", "lucide--text-search", "text"]],
  ["write_file", [CHANGE, A_FILE, "lucide--file-plus", "path", "site"]],
  ["edit_file", [CHANGE, A_FILE, "lucide--file-pen-line", "path", "site"]],
  ["delete_file", [REMOVE, A_FILE, "lucide--trash-2", "path", "site"]],
  ["run_command", [RUN, "a command", "lucide--square-terminal", "command"]],
  ["read_command", [READ, "what a command wrote", "lucide--scroll-text", null]],
  [
    "end_command",
    [["end", "Ending", "Ended", "stop"], "a command", "lucide--ban", null],
  ],
  [
    "finish_step",
    [
      ["put", "Putting", "Put", "run"],
      "it live",
      "lucide--circle-check",
      "title",
      "site",
    ],
  ],
]);

const MAKE: ToolVerb = ["make", "Making", "Made", "run"];

/** A call whose name is not known, or does not say what it does. */
const A_CALL = wordsOf(MAKE, "a call of the engine", "lucide--database");

const CALL_NAME = /^[A-Za-z0-9.]*\/?[A-Za-z0-9.]*$/;
const DETAIL_MAX = 120;

/** How a line that a finished step gave back begins, and what that says. */
const STEP_ENDS: readonly (readonly [begins: RegExp, says: string])[] = [
  [/^The step is live as version (\d+)\./, "Live as version $1"],
  [
    /^The check of the types is red, and nothing went live\./,
    "The check found mistakes, and nothing went live",
  ],
  [/^Nothing went live with this call/, "Nothing new to put live"],
];

/** What a tool was called with, as its words read it. */
interface ToolInput {
  /** The text in a field; `null` where it holds none. */
  readonly text: (field: string) => string | null;
  /** The entries of `calls`; empty where there are none. */
  readonly calls: readonly unknown[];
  /** It is no whole JSON, so nobody knows what stood behind the cut. */
  readonly isCut: boolean;
}

/**
 * A tool call in words. The raw name is never the sentence: a tool for files, commands and steps reads
 * as its own sentence, a call of the engine as what its name says, and any other tool as "a tool", with
 * its name in words as the detail. A file is said as what it is to the merchant ({@link fileInWords}).
 * `input` is the JSON text the tool was called with, `null` while that has not come.
 */
export function wordsOfCall(tool: string, input: string | null): ToolLabel {
  const read = readInput(input);
  if (tool === "engine") return engineLabel(read, input !== null);
  const known = TOOLS.get(tool);
  if (known === undefined) {
    return {
      words: wordsOf(USE, "a tool", "lucide--wrench"),
      detail: detailOf(printed(splitWords(tool))),
    };
  }
  const [verb, object, icon, detailField, acts] = known;
  const said =
    object === A_FILE ? (fileInWords(read.text("path")) ?? A_FILE) : object;
  return {
    words: wordsOf(verb, said, icon),
    detail: detailField === null ? null : detailOf(read.text(detailField)),
    ...(acts !== undefined && { acts }),
  };
}

/**
 * How a step ended, by the text that came back: as which version it is live, or that nothing went live.
 * One line about the step before can stand in front, so the second line is read too. `null` where
 * neither says it.
 */
export function wordsOfFinishedStep(result: string): string | null {
  for (const line of result.split("\n", 2)) {
    for (const [begins, says] of STEP_ENDS) {
      const found = begins.exec(line);
      if (found !== null) return found[0].replace(begins, says);
    }
  }
  return null;
}

/** What the engine was asked for: to look for a call, to tell about one, or to make one or several. */
function engineLabel(input: ToolInput, hasCome: boolean): ToolLabel {
  const asked = input.text("do");
  if (asked === "find") {
    const lookFor: ToolVerb = ["look for", "Looking for", "Looked for", "find"];
    return {
      words: wordsOf(lookFor, "the right call", "lucide--search"),
      detail: detailOf(input.text("words")),
    };
  }
  if (asked === "read") {
    return {
      words: wordsOf(READ, "how a call is made", "lucide--book-open"),
      detail: detailOf(input.text("call")),
    };
  }
  if (input.isCut)
    return {
      words: A_CALL,
      detail: detailOf(input.text("call")),
      acts: "shop",
    };

  const calls = asked === "call" ? input.calls.map(callOf) : [];
  const [first] = calls;
  if (first === undefined)
    return { words: A_CALL, detail: null, ...(hasCome && { acts: "shop" }) };
  const onlyLooks = calls.every((call) => call.onlyLooks);
  const reach: Pick<ToolLabel, "acts"> = onlyLooks ? {} : { acts: "shop" };
  if (calls.length === 1) return { ...first.part, ...reach };
  return {
    words: onlyLooks
      ? wordsOf(LOOK_UP, `${calls.length} things`, "lucide--search")
      : wordsOf(MAKE, `${calls.length} changes`, "lucide--database"),
    detail: null,
    ...reach,
    parts: calls.map((call) => call.part),
  };
}

/** One entry of `calls` in words, and whether it changes nothing. */
function callOf(entry: unknown): { part: ToolPart; onlyLooks: boolean } {
  const name = textOf(fieldsOf(entry)["call"]);
  const said = name === null ? null : callInWords(name);
  return {
    part: { words: said?.words ?? A_CALL, detail: detailOf(name) },
    onlyLooks: said?.onlyLooks ?? false,
  };
}

/**
 * The name of a call in words, and whether such a call changes nothing: `UpdateProduct` updates a
 * product. A name that says no thing is about the part in front of it: `admin.channel.get` looks up a
 * channel. `null` for a name that does not open with a verb, or is about nothing.
 */
function callInWords(
  name: string,
): { words: ToolWords; onlyLooks: boolean } | null {
  if (!CALL_NAME.test(name)) return null;
  const segments = name.split(/[./]/);
  const said = splitWords(segments.at(-1) ?? "");
  const isBatch = said[0] === "batch";
  const [head = "", ...rest] = isBatch ? said.slice(1) : said;
  const verb = VERBS.get(head);
  if (verb === undefined) return null;
  const [base, , , kind] = verb;
  const named = printed(objectOf(rest));
  const thing =
    named === ""
      ? contextOf(segments.at(-2) ?? "", isBatch || kind === "list")
      : named;
  if (thing === "") return null;
  return {
    words: wordsOf(verb, withArticle(thing), KIND_ICONS[kind]),
    onlyLooks: LOOKING_KINDS.has(kind) || LOOKING_VERBS.has(base),
  };
}

/** The thing that the part in front of a verb names, one or several; empty where it names none. */
function contextOf(part: string, isSeveral: boolean): string {
  const thing = printed(splitWords(part.replace(/Service$/, "")));
  if (!isSeveral || thing === "" || hasNoArticle(thing)) return thing;
  const last = lastWordOf(thing);
  return `${thing.slice(0, -last.length)}${pluralOf(last)}`;
}

function withArticle(thing: string): string {
  if (hasNoArticle(thing)) return thing;
  return `${VOWEL_SOUND.test(thing) ? "an" : "a"} ${thing}`;
}

/** Several things have no article (`orders`, but not `address`, `status` or `analysis`), nor has an uncounted one. */
function hasNoArticle(thing: string): boolean {
  const last = lastWordOf(thing);
  return UNCOUNTED.has(last) || /(?<![sui])s$/.test(last);
}

function lastWordOf(thing: string): string {
  return thing.slice(thing.lastIndexOf(" ") + 1);
}

/**
 * The fields of an input. A long one is cut before it comes here and is no JSON any more: a field of it
 * is the first whole text that stands behind its name.
 */
function readInput(input: string | null): ToolInput {
  const whole = input === null ? null : parsed(input);
  if (input !== null && whole === undefined)
    return {
      text: (field) => firstTextBehind(field, input),
      calls: [],
      isCut: true,
    };
  const fields = fieldsOf(whole);
  const calls = fields["calls"];
  return {
    text: (field) => textOf(fields[field]),
    calls: Array.isArray(calls) ? calls : [],
    isCut: false,
  };
}

function firstTextBehind(field: string, input: string): string | null {
  const behind = new RegExp(
    String.raw`"${field}"\s*:\s*("[^"\\]*(?:\\.[^"\\]*)*")`,
  );
  try {
    return textOf(JSON.parse(behind.exec(input)?.[1] ?? ""));
  } catch {
    // There is none, it holds what no JSON text may hold, or it is too long to be read.
    return null;
  }
}

/** What a JSON text says, or `undefined` where it is none. */
function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

function fieldsOf(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null ? { ...value } : {};
}

function textOf(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function wordsOf(verb: ToolVerb, object: string, icon: string): ToolWords {
  const [base, progressive, past] = verb;
  const tail = object === "" ? "" : ` ${object}`;
  return {
    running: `${progressive}${tail}`,
    done: `${past}${tail}`,
    failed: `Could not ${base}${tail}`,
    unfinished: `Did not finish ${progressive.toLowerCase()}${tail}`,
    icon,
  };
}

/** One line of a text, cut where it is long; `null` where nothing stands in it. */
function detailOf(text: string | null): string | null {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  if (line === "") return null;
  return line.length > DETAIL_MAX ? `${line.slice(0, DETAIL_MAX - 1)}…` : line;
}

function objectOf(words: readonly string[]): readonly string[] {
  const end = words.findIndex((word) => OBJECT_ENDS.has(word));
  return end === -1 ? words : words.slice(0, end);
}

function printed(words: readonly string[]): string {
  return DASHBOARD_WORDS.reduce(
    (line, [engine, dashboard]) => line.replace(engine, dashboard),
    joinWords(words),
  );
}

function pluralOf(word: string): string {
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return /(?:s|x|z|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
}
