import type { ChatHandoff } from "../../type/chat-workplace.types.ts";
import type {
  StreamAnswerLine,
  StreamAnswerTurn,
  StreamChatTurn,
  StreamSaidLine,
  StreamSaidTurn,
  StreamState,
  StreamTextLine,
  StreamToolLine,
  StreamToolStatus,
  StreamTurn,
} from "../../type/stream/stream.types.ts";

import { bounded } from "./stream-turns.ts";

/**
 * THE CONVERSATION'S OWN TURNS — what the merchant said in the command bar and
 * what the assistant answered, as pure changes of the stream's state.
 *
 * A chat turn is a line at the FOOT: it never moves a cursor (`mounted`,
 * `view` and `address` name page turns), it is never live or unmounted, and it
 * draws no separator of its own. Nothing here runs while no stream is running.
 * The classic layout keeps the lines and draws none in its column.
 *
 * AN ANSWER IS OPEN WHILE IT IS THE FOOT. A page the answer itself opened
 * stands under it as the next turn; whatever the assistant writes after that
 * begins a new answer under that page, so the column always reads in the order
 * things happened.
 */

/** The merchant's line, at the foot. */
export function appendSaid(
  state: StreamState,
  line: StreamSaidLine,
): StreamState {
  if (state.stream === "") return state;
  return appendChat(state, (id): StreamSaidTurn => ({
    kind: "said",
    id,
    handoff: null,
    ...line,
  }));
}

/**
 * Lines that were said and answered out of the conversation's sight come into it, at the foot, as
 * they are: an answer still being written is written on there.
 */
export function takeTurns(
  state: StreamState,
  lines: readonly StreamChatTurn[],
): StreamState {
  if (state.stream === "" || lines.length === 0) return state;
  const taken = lines.map(({ id }) => id);
  const keep = [
    ...taken,
    state.mounted,
    state.address,
    ...state.held,
    ...state.touched,
  ];
  const settled = settleAnswers(state);
  return { ...settled, turns: bounded([...settled.turns, ...lines], keep) };
}

/** A workplace beside the conversation runs what the merchant said: his line says how far it is. */
export function handOver(
  state: StreamState,
  entryId: string,
  handoff: ChatHandoff,
): StreamState {
  const turns = state.turns.map((turn) =>
    turn.kind === "said" && turn.entryId === entryId
      ? { ...turn, handoff }
      : turn,
  );
  return { ...state, turns };
}

/**
 * The reply is on its way: an answer with nothing in it yet holds its place at
 * the foot. Nothing when the foot already is an answer still being written.
 */
export function openAnswer(state: StreamState, at: number): StreamState {
  if (state.stream === "" || openFoot(state) !== null) return state;
  return appendChat(settleAnswers(state), (id): StreamAnswerTurn => ({
    kind: "answer",
    id,
    lines: [],
    at,
    pending: true,
  }));
}

/**
 * One line of the reply: written into the answer at the foot while that answer
 * is open, and the first line of a new answer when something else — a page the
 * reply opened, the merchant's next line — stands there now. A line of nothing
 * but blank space is not written: it draws nothing, and under a page it would
 * open an answer with nothing in it. A line that stands there already is passed
 * over, except a text that is still growing: the longer one, and at last the
 * whole one, takes its place.
 */
export function writeAnswer(
  state: StreamState,
  line: StreamAnswerLine,
  at: number,
): StreamState {
  if (state.stream === "") return state;
  if (line.kind === "text" && line.text.trim() === "") return state;
  const foot = openFoot(state);
  if (foot === null) {
    return appendChat(settleAnswers(state), (id): StreamAnswerTurn => ({
      kind: "answer",
      id,
      lines: [line],
      at,
      pending: true,
    }));
  }
  const written = foot.lines.find(({ entryId }) => entryId === line.entryId);
  if (written !== undefined && !isGrowing(written)) return state;
  const lines =
    written === undefined
      ? [...foot.lines, line]
      : foot.lines.map((each) => (each === written ? line : each));
  const grown: StreamAnswerTurn = { ...foot, lines };
  return { ...state, turns: [...state.turns.slice(0, -1), grown] };
}

/**
 * Nothing is being written into the column any more — the reply is over, or the
 * page stopped hearing it: no answer is open, and an answer that never got a
 * line — the turn ended, was refused, or went out of hearing with nothing said
 * — goes. A tool still in flight is left as it is: only the turn's END says it
 * never came back ({@link endAnswers}); a reply that is heard again settles it.
 * A text that is still growing goes with the answer's close: whoever knows the
 * whole of it writes it before.
 */
export function settleAnswers(state: StreamState): StreamState {
  if (!state.turns.some((turn) => turn.kind === "answer" && turn.pending))
    return state;
  const turns = state.turns.flatMap((turn): readonly StreamTurn[] => {
    if (turn.kind !== "answer" || !turn.pending) return [turn];
    const lines = turn.lines.filter((line) => !isGrowing(line));
    return lines.length === 0 ? [] : [{ ...turn, lines, pending: false }];
  });
  return { ...state, turns };
}

/** The backend refused the merchant's line before anything came of it: the line is taken back. */
export function withdrawSaid(state: StreamState, entryId: string): StreamState {
  const turns = state.turns.filter(
    (turn) => turn.kind !== "said" || turn.entryId !== entryId,
  );
  return turns.length === state.turns.length ? state : { ...state, turns };
}

/** A text that is still being written. */
export function isGrowing(
  line: StreamAnswerLine,
): line is StreamTextLine & { readonly isGrowing: true } {
  return line.kind === "text" && line.isGrowing === true;
}

/** The answer at the foot that is still being written, or `null`. */
function openFoot(state: StreamState): StreamAnswerTurn | null {
  const foot = state.turns.at(-1);
  return foot?.kind === "answer" && foot.pending ? foot : null;
}

function appendChat(
  state: StreamState,
  mint: (id: string) => StreamTurn,
): StreamState {
  const minted = state.minted + 1;
  const turn = mint(`${state.stream}.${String(minted)}`);
  const keep = [
    turn.id,
    state.mounted,
    state.address,
    ...state.held,
    ...state.touched,
  ];
  return { ...state, minted, turns: bounded([...state.turns, turn], keep) };
}

/**
 * A tool's result came back: the earliest call of that id still in flight is done, or failed.
 * It is looked for in EVERY answer, not only the open one — a tool that opens a page settles
 * after the page it opened became the foot, and an id may repeat (one agent names a call by its
 * tool), so the earliest in flight is the one a result answers. A result nothing waits for changes
 * nothing.
 */
export function settleTool(
  state: StreamState,
  toolId: string,
  failed: boolean,
): StreamState {
  const holds = (line: StreamAnswerLine): boolean =>
    line.kind === "tool" && line.toolId === toolId && line.status === "running";
  const answer = state.turns.find(
    (turn): turn is StreamAnswerTurn =>
      turn.kind === "answer" && turn.lines.some(holds),
  );
  if (answer === undefined) return state;
  const step = answer.lines.findIndex(holds);
  const status: StreamToolStatus = failed ? "failed" : "done";
  const lines = answer.lines.map((line, index) =>
    index === step && line.kind === "tool" ? { ...line, status } : line,
  );
  return {
    ...state,
    turns: state.turns.map((turn) =>
      turn === answer ? { ...answer, lines } : turn,
    ),
  };
}

/**
 * The reply's turn is over: nothing is being written any more, and a tool still in flight will
 * never come back — it reads as unfinished from here on, in whichever answer it stands.
 */
export function endAnswers(state: StreamState): StreamState {
  const settled = settleAnswers(state);
  if (!settled.turns.some(inFlight)) return settled;
  return {
    ...settled,
    turns: settled.turns.map((turn) => (inFlight(turn) ? cutOff(turn) : turn)),
  };
}

/** An answer one of whose tools has not come back. */
function inFlight(turn: StreamTurn): turn is StreamAnswerTurn {
  return turn.kind === "answer" && turn.lines.some(flying);
}

function flying(line: StreamAnswerLine): line is StreamToolLine {
  return line.kind === "tool" && line.status === "running";
}

function cutOff(answer: StreamAnswerTurn): StreamAnswerTurn {
  const lines = answer.lines.map((line): StreamAnswerLine =>
    flying(line) ? { ...line, status: "unfinished" } : line,
  );
  return { ...answer, lines };
}
