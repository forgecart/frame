import { DataFault } from "../fault.ts";
import { sampleAnswers } from "../person/sample.ts";
import type { SampleState } from "../sample-data.ts";
import type {
  Chats,
  FollowInto,
  News,
  OutgoingMessage,
  PictureBytes,
  Row,
  Run,
  Thread,
  WordsTold,
} from "./chats.ts";
import { sampleThreads } from "./sample-threads.ts";

/** The states of the sample data that show how the assistant answers. The person and the shop are the ones of `signed-in`. */
export const CHAT_STATES = [
  /** Each step of an answer waits for the event `frame-sample-next` of the window. */
  "chat-by-hand",
  /** The work on each message fails at its third step. */
  "chat-fails",
  /** As `chat-by-hand`, and each message is refused at the first step. */
  "chat-refused",
  /** To stop the work has no answer, and the work goes on. */
  "chat-stop-lost",
  /** No call has an answer, and the connection never stands. */
  "chat-offline",
] as const;

/** How long each step of an answer takes. */
const STEP_MS = 300;

/** The step at which the work fails in `chat-fails`. */
const FAILS_AT = 3;

/** More than the sample has in one state, so one page has them all. */
const ALL = 100;

/** The person of `signed-in`. */
const PERSON = "person-1";

/** What the assistant asks its two tools for. */
const ASKED = '{"path":"apps/storefront/src/app/page.tsx"}';

/** One step of an answer: a piece of a text, or a row. */
type Step =
  | { readonly kind: "words"; readonly part: number; readonly text: string }
  | {
      readonly kind: "row";
      readonly row: Partial<Row>;
      readonly finishedPart: number;
    };

/** A text in pieces, and then its row. */
function textPart(part: number, pieces: readonly string[]): Step[] {
  return [
    ...pieces.map((text): Step => ({ kind: "words", part, text })),
    { kind: "row", row: { text: pieces.join("") }, finishedPart: part },
  ];
}

/** The use of a tool, and its result. */
function toolPart(part: number, tool: string): Step[] {
  const both = { tool, callId: `call-${part}` };
  return [
    {
      kind: "row",
      row: { ...both, kind: "call", text: ASKED },
      finishedPart: part,
    },
    { kind: "row", row: { ...both, kind: "result" }, finishedPart: 0 },
  ];
}

/** Every answer. One more step behind these ends the work. */
const STEPS: readonly Step[] = [
  ...textPart(1, ["I will look ", "at your home", " page first."]),
  ...toolPart(2, "read_file"),
  ...toolPart(3, "edit_file"),
  ...textPart(4, ["✓ The title of ", "your home page ", "is larger now."]),
];

/** A message and the work on it. */
interface Sent {
  row: Row;
  run: Run;
}

/** A conversation as the made-up engine keeps it. */
interface Talk {
  thread: Thread;
  /** All rows that have a place, in their order, as they are told. */
  readonly rows: { row: Row; readonly finishedPart: number }[];
  /** All messages, those that wait among them. */
  readonly sent: Sent[];
  waiting: readonly Sent[];
  working: Sent | null;
  last: Run | null;
  /** How many steps of the answer were told. */
  steps: number;
  /** The text that has no row yet, from its first letter on. */
  writing: WordsTold | null;
  /** The next step is asked for and has not come. */
  isAsked: boolean;
  readonly pictures: Map<string, PictureBytes>;
  readonly listeners: Set<Listener>;
  /** Ends once the conversation is deleted. */
  readonly gone: AbortController;
}

interface Listener {
  readonly into: FollowInto;
  readonly signal: AbortSignal;
}

function talkOf(thread: Thread): Talk {
  return {
    thread,
    rows: [],
    sent: [],
    waiting: [],
    working: null,
    last: null,
    steps: 0,
    writing: null,
    isAsked: false,
    pictures: new Map(),
    listeners: new Set(),
    gone: new AbortController(),
  };
}

/** A text of the assistant, where `more` does not say otherwise. */
function rowOf(id: string, runId: string, more: Partial<Row>): Row {
  return {
    id,
    kind: "text",
    place: null,
    text: "",
    cut: false,
    tool: null,
    callId: null,
    failed: false,
    stopped: false,
    takenBack: false,
    byMemberId: null,
    runId,
    runEnd: null,
    pictures: [],
    crash: null,
    at: new Date(),
    ...more,
  };
}

function standingOf(talk: Talk): News {
  return {
    kind: "standing",
    lastPlace: talk.rows.length,
    thread: talk.thread,
    working: talk.working?.run ?? null,
    last: talk.last,
    // A message waits here for its own conversation alone.
    wait: "none",
    waiting: talk.waiting.map(({ row }) => row),
    earlier: 0,
  };
}

function tellTo({ into, signal }: Listener, news: News): void {
  if (!signal.aborted) into.news(news);
}

function tell(talk: Talk, news: News): void {
  for (const listener of talk.listeners) tellTo(listener, news);
}

/** Gives a row the next place and tells it. */
function putRow(talk: Talk, row: Row, finishedPart: number): Row {
  const placed = { ...row, place: talk.rows.length + 1 };
  talk.rows.push({ row: placed, finishedPart });
  const lastPlace = talk.rows.length;
  tell(talk, { kind: "row", lastPlace, row: placed, finishedPart });
  return placed;
}

/** Waits until `signal` ends. */
function ended(signal: AbortSignal): Promise<void> {
  return new Promise((over) => {
    if (signal.aborted) over();
    else signal.addEventListener("abort", () => over(), { once: true });
  });
}

function noAnswer(): DataFault {
  return new DataFault({ code: "unavailable", kind: "no-answer" });
}

function notFound(): DataFault {
  return new DataFault({ code: "chat.not_found", kind: "said-no" });
}

function refusal(): DataFault {
  return new DataFault({
    code: "sample.refused",
    kind: "said-no",
    text: "The server said no.",
  });
}

/** What runs the next step where nobody else does. */
function nextIn(state: SampleState): (run: () => void) => void {
  if (state === "chat-by-hand" || state === "chat-refused")
    return (run) =>
      window.addEventListener("frame-sample-next", () => run(), { once: true });
  return (run) => void setTimeout(run, STEP_MS);
}

/**
 * A made-up assistant that answers each message in the same 13 steps, as `state` says.
 * All of it stands in the memory of the page. `next` runs the next step.
 */
export function sampleChats(
  state: SampleState,
  next: (run: () => void) => void = nextIn(state),
): Chats {
  const isOffline = state === "chat-offline" || state === "no-answer";
  const { reach } = sampleAnswers(isOffline ? "no-answer" : "signed-in");
  const threads = sampleThreads(isOffline ? "failed" : "several");
  /** The conversations that were made here, and those of the list that were asked for. */
  const talks = new Map<string, Talk>();
  /** How many runs there were so far. */
  let runs = 0;

  async function findTalk(id: string): Promise<Talk | undefined> {
    const { signal } = new AbortController();
    const lists = await Promise.all(
      (["open", "archived"] as const).map((which) =>
        threads.list({ state: which, page: 1, size: ALL }, signal),
      ),
    );
    const known = talks.get(id);
    if (known !== undefined) return known;
    const thread = lists
      .flatMap((list) => list.threads)
      .find((each) => each.id === id);
    return thread === undefined ? undefined : keepTalk(thread);
  }

  function keepTalk(thread: Thread): Talk {
    const talk = talkOf(thread);
    talks.set(thread.id, talk);
    return talk;
  }

  async function reachTalk(id: string): Promise<Talk> {
    const talk = await findTalk(id);
    if (talk === undefined) throw notFound();
    return talk;
  }

  /** Tells how the conversation stands. Where nothing works, the first waiting message has its turn by that. */
  function goOn(talk: Talk): void {
    const first = talk.working === null ? talk.waiting[0] : undefined;
    if (first !== undefined) {
      first.run = { ...first.run, state: "working" };
      talk.waiting = talk.waiting.slice(1);
      talk.working = first;
      talk.steps = 0;
    }
    tell(talk, standingOf(talk));
    if (first === undefined) return;
    first.row = putRow(talk, first.row, 0);
    askNext(talk);
  }

  /** Asks for the next step. One that was asked for before a stop counts for the message behind it. */
  function askNext(talk: Talk): void {
    if (talk.isAsked) return;
    talk.isAsked = true;
    next(() => {
      talk.isAsked = false;
      if (talk.working !== null) step(talk, talk.working.run);
    });
  }

  function step(talk: Talk, run: Run): void {
    talk.steps += 1;
    if (state === "chat-fails" && talk.steps === FAILS_AT) {
      endWork(talk, "failed", "agent_run.failed");
      return;
    }
    const told = STEPS.at(talk.steps - 1);
    if (told === undefined) {
      endWork(talk, "done", null);
      return;
    }
    if (told.kind === "words") write(talk, run, told.part, told.text);
    else {
      talk.writing = null;
      const id = `${run.id}-step-${talk.steps}`;
      putRow(talk, rowOf(id, run.id, told.row), told.finishedPart);
    }
    askNext(talk);
  }

  /** Tells one more piece of a text. */
  function write(talk: Talk, run: Run, part: number, text: string): void {
    const before = talk.writing?.text ?? "";
    const words: WordsTold = {
      runId: run.id,
      attempt: run.attempt,
      part,
      kind: "text",
      start: before.length,
      text,
      whole: false,
      tool: null,
    };
    talk.writing = { ...words, start: 0, text: before + text, whole: true };
    tell(talk, { kind: "words", lastPlace: talk.rows.length, words });
  }

  /** Ends the work, and the next message begins in the same moment. */
  function endWork(
    talk: Talk,
    how: "done" | "failed" | "stopped",
    code: string | null,
  ): void {
    const { working } = talk;
    if (working === null) return;
    endRun(working, how, code);
    for (const each of talk.rows)
      if (each.row.id === working.row.id) each.row = working.row;
    talk.last = working.run;
    talk.working = null;
    talk.writing = null;
    goOn(talk);
  }

  function endRun(sent: Sent, how: Run["state"], code: string | null): void {
    sent.run = { ...sent.run, state: how, endCode: code, endAt: new Date() };
    sent.row = { ...sent.row, runEnd: { state: how, code } };
  }

  /** Puts a message behind those that wait. */
  function take(talk: Talk, message: OutgoingMessage): Sent {
    runs += 1;
    const pictures = message.pictures.map(({ kind, bytes }, index) => {
      const id = `${message.id}-picture-${index + 1}`;
      talk.pictures.set(id, { kind, bytes });
      return { id, kind, bytes: bytes.length };
    });
    const run: Run = {
      id: `run-${runs}`,
      attempt: 1,
      messageId: message.id,
      state: "waiting",
      endCode: null,
      endAt: null,
    };
    const row = rowOf(message.id, run.id, {
      kind: "person",
      text: message.text,
      byMemberId: PERSON,
      pictures,
    });
    const sent: Sent = { row, run };
    talk.sent.push(sent);
    talk.waiting = [...talk.waiting, sent];
    const title = talk.thread.title || message.text;
    talk.thread = { ...talk.thread, title, at: row.at };
    return sent;
  }

  return {
    list: threads.list,

    async create(id) {
      const talk =
        (await findTalk(id)) ??
        keepTalk({
          id,
          title: "",
          state: "open",
          byMemberId: PERSON,
          at: new Date(),
        });
      return talk.thread;
    },

    async archive(id) {
      const aside = await threads.archive(id);
      const talk = talks.get(id);
      if (talk !== undefined) {
        talk.thread = { ...talk.thread, state: aside.state };
        tell(talk, standingOf(talk));
      }
      return aside;
    },

    async remove(id) {
      try {
        await threads.remove(id);
      } catch (fault) {
        // The list does not have those that were made here.
        if (!talks.has(id)) throw fault;
      }
      const talk = talks.get(id);
      if (talk === undefined) return;
      talks.delete(id);
      talk.working = null;
      talk.gone.abort();
    },

    async rows(threadId, { before, size }) {
      const { rows, waiting } = await reachTalk(threadId);
      const placed = rows
        .slice(0, before === null ? undefined : Math.max(before - 1, 0))
        .map(({ row }) => row);
      const all =
        before === null
          ? [...placed, ...waiting.map(({ row }) => row)]
          : placed;
      return all.toReversed().slice(0, size);
    },

    async send(message) {
      if (state === "chat-refused") {
        await new Promise<void>((over) => next(over));
        throw refusal();
      }
      const talk = await reachTalk(message.threadId);
      const known = talk.sent.find(({ row }) => row.id === message.id);
      if (known !== undefined) return { ...known };
      if (talk.thread.state === "archived") throw refusal();
      const sent = take(talk, message);
      goOn(talk);
      return { ...sent };
    },

    async picture(id) {
      await reach();
      for (const { pictures } of talks.values()) {
        const picture = pictures.get(id);
        if (picture !== undefined) return picture;
      }
      throw notFound();
    },

    async follow(threadId, into, signal) {
      if (isOffline) {
        into.standing("waiting");
        return ended(signal);
      }
      const talk = await reachTalk(threadId);
      if (signal.aborted) return;
      const listener = { into, signal };
      const place = into.place();
      const lastPlace = talk.rows.length;
      const missed = place === null ? [] : talk.rows.slice(place);
      const { writing } = talk;
      into.standing("following");
      tellTo(listener, standingOf(talk));
      for (const each of missed)
        tellTo(listener, { kind: "row", lastPlace, ...each });
      if (writing !== null)
        tellTo(listener, { kind: "words", lastPlace, words: writing });
      talk.listeners.add(listener);
      await ended(AbortSignal.any([signal, talk.gone.signal]));
      talk.listeners.delete(listener);
      if (!signal.aborted) throw notFound();
    },

    async stop(runId) {
      await reach();
      if (state === "chat-stop-lost") throw noAnswer();
      for (const talk of talks.values()) {
        const sent = talk.sent.find(({ run }) => run.id === runId);
        if (sent === undefined) continue;
        if (talk.working === sent)
          endWork(talk, "stopped", "agent_run.stopped_by_person");
        else if (talk.waiting.includes(sent)) {
          endRun(sent, "stopped", "agent_run.stopped_by_person");
          sent.row = { ...sent.row, takenBack: true };
          talk.waiting = talk.waiting.filter((each) => each !== sent);
          goOn(talk);
        }
        return sent.run;
      }
      throw notFound();
    },
  };
}
