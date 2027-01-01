"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { createStore, useStore, type StoreApi } from "zustand";

import type { ChatHandoff } from "../type/chat-workplace.types.ts";
import type {
  StreamAnswerLine,
  StreamArrival,
  StreamArrivalKind,
  StreamChatTurn,
  StreamEntry,
  StreamLanding,
  StreamLeaveCheck,
  StreamNavigation,
  StreamPageTurn,
  StreamSaidLine,
  StreamState,
  StreamVerdict,
  TurnLiveness,
  TurnReading,
} from "../type/stream/stream.types.ts";
import {
  appendSaid,
  endAnswers,
  handOver,
  isGrowing,
  openAnswer,
  settleAnswers,
  settleTool,
  takeTurns,
  withdrawSaid,
  writeAnswer,
} from "../util/stream/stream-chat-turns.ts";
import { classifyNavigation } from "../util/stream/stream-classify.ts";
import { streamEntries } from "../util/stream/stream-entries.ts";
import {
  EMPTY_STREAM,
  adoptUrl,
  appendPage,
  centreOn,
  freshBare,
  freshOn,
  holdTurn,
  leaveAddress,
  letGo,
  markAddress,
  movesPane,
  pageTurn,
  rebindInPlace,
  recordReading,
  retargetTurn,
  touchTurn,
  walkTo,
  withoutFrame,
  yieldFamily,
  type TurnFacts,
} from "../util/stream/stream-turns.ts";
import {
  familyHolders,
  turnLiveness,
  windowCentre,
} from "../util/stream/stream-window.ts";

/** The conversation, and what is worked out from it once for each change of it. */
interface StreamView {
  /** The conversation itself. Only the rules of `util/stream` change it. */
  readonly state: StreamState;
  /** The feed's entries, oldest first. */
  readonly entries: readonly StreamEntry[];
  /** How every page turn is drawn now, by its id. */
  readonly liveness: ReadonlyMap<string, TurnLiveness>;
  /** The kept turn of each store family — the page every other turn of the family waits for. */
  readonly holders: ReadonlyMap<string, StreamPageTurn>;
  /** The page turn most in view — the live window's centre. */
  readonly centre: string | null;
  /** The page turn whose URL the browser shows. */
  readonly address: string | null;
  /** The page turn the last landing drew. */
  readonly mounted: string | null;
  /** Some page of the conversation holds unsaved input — it will ask before it is destroyed. */
  readonly holding: boolean;
}

/** The list of the opened pages with all that changes it. */
export interface StreamStore extends StreamView {
  /** The shell is on screen and the conversation is running. */
  readonly armed: boolean;
  /** A navigation is in flight. */
  readonly navigating: boolean;
  /** The column's latest move, for the feed to carry out. */
  readonly arrival: StreamArrival | null;
  /** The page turn being asked whether it may leave, its question on screen. */
  readonly asking: string | null;

  /**
   * The shell arrived in `scope`: the conversation goes on where
   * the last shell left it, while it is still that scope's, or starts with its
   * first landing.
   */
  arm(scope: string): void;
  /** The shell left: its pages are gone, and everything registered against them is discarded. */
  disarm(): void;
  /** The dashboard was left: whoever signs in next finds nothing of this conversation. */
  forget(): void;
  setNavigating(navigating: boolean): void;
  /** What `navigation` would do to the conversation as it stands. */
  verdictFor(navigation: StreamNavigation): StreamVerdict;
  /**
   * A navigation landed. A first landing, or one in another scope than the
   * stream's (a channel switch), starts a FRESH stream on the landed page —
   * every kept turn was drawn for another tenant's client.
   *
   * Returns the turn that became the ADDRESS — the one the browser's entry is
   * to be stamped with — or `null` when no turn took the landing (a URL that
   * names no page) or the navigation wrote no entry.
   */
  land(landing: StreamLanding): string | null;
  /** The page already mounted was asked for again: the column goes back to it. */
  returnToMounted(): void;
  /** The shell drew a new column: it stands on the page in view at once. */
  restoreColumn(): void;
  /** The page turn with this id — `null` once the conversation it belonged to is gone. */
  pageOf(turnId: string): StreamPageTurn | null;
  /**
   * A turn's page became another URL's without a navigation — a create form
   * whose record now exists: the turn is that URL's now, its page kept.
   * Returns whether the turn is the one the browser shows — its history entry
   * is then the one to rewrite.
   */
  adoptUrl(turnId: string, url: string): boolean;
  /**
   * A turn that is not the mounted one moved ITSELF — a tab, a filter, a pane,
   * a bounce issued by its own page: it takes `url` where it stands, and the
   * browser's entry, which is another turn's, is left alone. `facts` are the
   * new URL's when its path moved; the turn's own stand otherwise.
   */
  retarget(turnId: string, url: string, facts: TurnFacts | null): void;
  /**
   * The merchant said something to the assistant: their line stands at the foot.
   * A line they just sent takes the column to it (`'end'`); one that waited in
   * the queue and went by itself arrives as a reply does (`'reply'`) — it
   * follows a reader who is at the end and only tells anyone else.
   */
  say(line: StreamSaidLine, arrival: "end" | "reply"): void;
  /**
   * What was said and answered out of sight comes into the conversation, at the foot, and the column
   * goes to it. `false` while no conversation is running: then it is still the caller's.
   */
  take(lines: readonly StreamChatTurn[]): boolean;
  /** The column goes to the newest line. */
  toFoot(): void;
  /**
   * The reply is on its way: an answer with nothing in it yet holds its place
   * at the foot. It arrives the way the line it answers did — the two are
   * written in one breath, and the column reads only the newest arrival.
   */
  awaitAnswer(at: number, arrival: "end" | "reply"): void;
  /**
   * One line of the reply — a block of prose the assistant wrote, or a tool it called. The
   * column is told of a text that still grows when its answer is opened, and not at each
   * piece: it follows the text from there by itself.
   */
  answer(line: StreamAnswerLine, at: number): void;
  /**
   * A tool the reply called came back. Nothing arrives with it — the step it settles already
   * stands in the column — so the foot is not told of a reply.
   */
  settleTool(toolId: string, failed: boolean): void;
  /**
   * The reply's turn is over: nothing is being written any more, and a tool still out never
   * came back.
   */
  endAnswers(): void;
  /**
   * The reply is no longer heard — the connection to it went, or its message waits for the
   * workspace: nothing is being written, and a tool still out stays out until the reply is
   * heard again or its turn ends.
   */
  settleAnswers(): void;
  /** A workplace beside the conversation runs the merchant's line: how far it is now. */
  handOver(entryId: string, handoff: ChatHandoff): void;
  /** The merchant's line was refused before anything came of it: it is taken back. */
  withdrawSaid(entryId: string): void;
  /** The column settled with this page turn most in view. */
  centreOn(turnId: string): void;
  /** What a live frame read off its page. */
  recordReading(turnId: string, reading: TurnReading): void;
  /** A turn's page holds unsaved input (or no longer does) — a held turn is never unmounted. */
  hold(turnId: string, held: boolean): void;
  /**
   * The merchant typed into a turn's drawn page (or that page is gone, or
   * stored all of it): the turn stays drawn wherever the column goes, so a
   * scroll never throws their input away.
   */
  touch(turnId: string, touched: boolean): void;
  /**
   * The page `turn` waits for: the kept turn of its store family, whose page
   * holds input and therefore stays the one drawn. `null` when nothing keeps
   * `turn` from being drawn.
   */
  holderOf(turn: StreamPageTurn): StreamPageTurn | null;
  /** The column goes to this page turn, without greeting it. */
  goTo(turnId: string): void;
  /**
   * The merchant chose to draw `turnId` in place of the page it waits for:
   * that page lets go of what was typed into it, and the window is centred on
   * the turn they asked for.
   */
  drawInstead(turnId: string): void;
  /**
   * A turn's page can refuse to leave. Its check is asked before anything
   * destroys the live turns at once; returns the function that withdraws it.
   */
  guardLeave(turnId: string, check: StreamLeaveCheck): () => void;
  /**
   * Every page that can refuse to leave is asked, in turn order, before the
   * live turns are destroyed together by leaving the shell's route. `false` at
   * the first refusal. Before signing out and before another store the shell
   * asks once for all of them instead (`mayLeave` of `useStreamLayout()`).
   *
   * A page holding unsaved input asks with a question of its own, so the
   * column goes to that turn first: the question stands over the page it is
   * about, and a refusal leaves the reader on it.
   */
  confirmLeaveAll(): Promise<boolean>;
  /**
   * The open page is asked before another one takes its place, in the classic layout. Only while
   * it holds unsaved input, and once: after a yes nothing in it is kept any more.
   */
  confirmLeavePage(): Promise<boolean>;
}

function viewOf(state: StreamState): StreamView {
  return {
    state,
    entries: streamEntries(state.turns),
    liveness: turnLiveness(state),
    holders: familyHolders(state),
    centre: windowCentre(state),
    address: state.address,
    mounted: state.mounted,
    holding: state.held.length > 0,
  };
}

/**
 * THE STREAM'S STORE — the conversation the content column is: every page the
 * merchant opened, in the order they opened it, as one state changed only
 * through the pure reducers of `util/stream/stream-turns.ts`.
 *
 * It holds RECORDS, never pages: a turn's page is drawn by its frame from the
 * turn's URL while the turn is live (`liveness`) and stands as a shimmer of its
 * last height while it is not. The classic layout draws one of them, the open
 * page, and keeps the records as they are: the stream layout goes on with them.
 * Nothing is persisted — a reload starts one turn.
 */
export function createStreamStore(): StoreApi<StreamStore> {
  return createStore<StreamStore>()((set, get) => {
    const leaveChecks = new Map<string, StreamLeaveCheck>();
    /** The conversation the last shell left behind. */
    let left: StreamState = EMPTY_STREAM;
    let streams = 0;
    let arrivals = 0;

    /** The one way the conversation changes; `false` when nothing moved. */
    function change(by: (state: StreamState) => StreamState): boolean {
      const before = get().state;
      const after = by(before);
      if (after === before) return false;
      set(viewOf(after));
      return true;
    }

    function announce(
      turnId: string,
      kind: StreamArrivalKind,
      enter: boolean,
    ): void {
      arrivals += 1;
      set({ arrival: { seq: arrivals, turnId, kind, enter } });
    }

    function announceMounted(kind: StreamArrivalKind, enter: boolean): void {
      const { mounted } = get();
      if (mounted !== null) announce(mounted, kind, enter);
    }

    /** A chat line changed the conversation's foot: the column is told. */
    function changeFoot(
      by: (state: StreamState) => StreamState,
      kind: "end" | "reply",
    ): boolean {
      if (!change(by)) return false;
      const foot = get().state.turns.at(-1);
      if (foot !== undefined) announce(foot.id, kind, false);
      return true;
    }

    /** A turn's page is asked whether it may go; one without a question of its own always may. */
    async function mayLeave(turnId: string): Promise<boolean> {
      const check = leaveChecks.get(turnId);
      if (check === undefined) return true;
      if (get().state.held.includes(turnId)) set({ asking: turnId });
      try {
        return await check();
      } finally {
        set({ asking: null });
      }
    }

    /** A fresh stream on the landed page; `true` when that page is a turn. */
    function startOn({ facts, scope, url }: StreamLanding): boolean {
      leaveChecks.clear();
      streams += 1;
      const stream = `${Date.now().toString(36)}-${String(streams)}`;
      if (!facts.hasPage) {
        change(() => freshBare(stream, scope));
        return false;
      }
      change(() => freshOn(stream, scope, url, facts));
      announceMounted("restore", false);
      return true;
    }

    /** The verdict applied to the running stream; `true` when a turn took the landing. */
    function applyVerdict({ verdict, url, facts }: StreamLanding): boolean {
      if (verdict.kind === "none") {
        change(leaveAddress);
        return false;
      }
      const before = get().state;
      const walked =
        verdict.kind === "walk" ? pageTurn(before.turns, verdict.turnId) : null;
      if (walked !== null) {
        change((state) =>
          yieldFamily(rebindInPlace(walkTo(state, walked.id), url, facts)),
        );
        announceMounted("page", false);
        return true;
      }
      if (verdict.kind !== "in-place" || before.mounted === null) {
        change((state) => yieldFamily(appendPage(state, url, facts)));
        announceMounted("page", true);
        return true;
      }
      // Another pane of the page it hosts changes the turn's height under the reader: back to its line.
      const pane = movesPane(before, before.mounted, url);
      change((state) => yieldFamily(rebindInPlace(state, url, facts)));
      if (pane || before.mounted !== before.view)
        announceMounted("scroll", false);
      return true;
    }

    return {
      ...viewOf(EMPTY_STREAM),
      armed: false,
      navigating: false,
      arrival: null,
      asking: null,

      arm(scope) {
        set({ armed: true });
        if (left.scope === scope) change(() => left);
      },
      disarm() {
        left = withoutFrame(get().state);
        leaveChecks.clear();
        set({ armed: false, arrival: null, asking: null });
        change(() => EMPTY_STREAM);
      },
      forget() {
        left = EMPTY_STREAM;
      },
      setNavigating: (navigating) => set({ navigating }),
      verdictFor: (navigation) => classifyNavigation(get().state, navigation),
      land(landing) {
        const { stream, scope } = get().state;
        const fresh = stream === "" || scope !== landing.scope;
        const taken = fresh ? startOn(landing) : applyVerdict(landing);
        if (!taken || !landing.wroteLocation) return null;
        change(markAddress);
        return get().address;
      },
      returnToMounted: () => announceMounted("scroll", false),
      restoreColumn() {
        const { centre } = get();
        if (centre !== null) announce(centre, "restore", false);
      },
      pageOf: (turnId) => pageTurn(get().state.turns, turnId),
      adoptUrl(turnId, url) {
        change((state) => adoptUrl(state, turnId, url));
        return get().address === turnId;
      },
      retarget(turnId, url, facts) {
        const pane = movesPane(get().state, turnId, url);
        change((state) => {
          const turn = pageTurn(state.turns, turnId);
          return turn === null
            ? state
            : retargetTurn(state, turnId, url, facts ?? turn);
        });
        if (pane) announce(turnId, "scroll", false);
      },
      say(line, arrival) {
        changeFoot((state) => appendSaid(state, line), arrival);
      },
      take: (lines) => changeFoot((state) => takeTurns(state, lines), "end"),
      toFoot() {
        const foot = get().state.turns.at(-1);
        if (foot !== undefined) announce(foot.id, "end", false);
      },
      awaitAnswer(at, arrival) {
        changeFoot((state) => openAnswer(state, at), arrival);
      },
      answer(line, at) {
        const write = (state: StreamState) => writeAnswer(state, line, at);
        if (isGrowing(line)) {
          changeFoot((state) => openAnswer(state, at), "reply");
          change(write);
        } else changeFoot(write, "reply");
      },
      settleTool(toolId, failed) {
        change((state) => settleTool(state, toolId, failed));
      },
      endAnswers() {
        change(endAnswers);
      },
      settleAnswers() {
        change(settleAnswers);
      },
      handOver(entryId, handoff) {
        change((state) => handOver(state, entryId, handoff));
      },
      withdrawSaid(entryId) {
        change((state) => withdrawSaid(state, entryId));
      },
      centreOn(turnId) {
        change((state) => centreOn(state, turnId));
      },
      recordReading(turnId, reading) {
        change((state) => recordReading(state, turnId, reading));
      },
      hold(turnId, held) {
        change((state) => holdTurn(state, turnId, held));
      },
      touch(turnId, touched) {
        change((state) => touchTurn(state, turnId, touched));
      },
      holderOf(turn) {
        if (turn.family === null) return null;
        const holder = get().holders.get(turn.family) ?? null;
        return holder === null || holder.id === turn.id ? null : holder;
      },
      goTo(turnId) {
        if (get().pageOf(turnId) !== null) announce(turnId, "scroll", false);
      },
      drawInstead(turnId) {
        const turn = get().pageOf(turnId);
        const holder = turn === null ? null : get().holderOf(turn);
        if (holder === null) return;
        change((state) => centreOn(letGo(state, holder.id), turnId));
      },
      guardLeave(turnId, check) {
        leaveChecks.set(turnId, check);
        return () => {
          if (leaveChecks.get(turnId) !== check) return;
          leaveChecks.delete(turnId);
          get().hold(turnId, false);
        };
      },
      async confirmLeaveAll() {
        for (const { id } of get().state.turns) {
          if (get().state.held.includes(id)) announce(id, "scroll", false);
          if (!(await mayLeave(id))) return false;
        }
        return true;
      },
      async confirmLeavePage() {
        const { held, mounted } = get().state;
        if (mounted === null || !held.includes(mounted)) return true;
        if (!(await mayLeave(mounted))) return false;
        get().hold(mounted, false);
        return true;
      },
    };
  });
}

const StreamContext = createContext<StoreApi<StreamStore> | null>(null);

/** Keeps the list of the opened pages of one window and hands it down to `useStream()`. It is made for this window alone: one server draws the pages of many people. */
export function StreamProvider({ children }: { children?: ReactNode }) {
  const [store] = useState(() => createStreamStore());
  return createElement(StreamContext, { value: store }, children);
}

/** The list of the opened pages itself, for what changes it. What draws it asks `useStream()`. */
export function useStreamStore(): StoreApi<StreamStore> {
  const store = useContext(StreamContext);
  if (store === null) throw new Error("useStream() needs a StreamProvider.");
  return store;
}

/** What `select` takes from the list of the opened pages: `useStream((stream) => stream.entries)`. */
export function useStream<T>(select: (stream: StreamStore) => T): T {
  return useStore(useStreamStore(), select);
}
