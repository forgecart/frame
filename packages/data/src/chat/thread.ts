import type { News, Row, Run, Thread, Wait } from "./chats.ts";
import {
  finishParts,
  joinWords,
  standingParts,
  type PartInWriting,
} from "./words.ts";

/** One conversation as the page knows it. Each function here makes the next one and leaves the one it was given as it is. */
export interface ThreadState {
  /** Null for a conversation in which nothing was said yet: the first message makes it. */
  readonly id: string | null;
  /** Null until the first standing came. */
  readonly thread: Thread | null;
  /** By their place, the lowest first, none twice. */
  readonly rows: readonly Row[];
  /** The first rows were put in. */
  readonly isRead: boolean;
  /** Older rows are left that are not here. */
  readonly hasOlder: boolean;
  /** The highest place that the page has; until the first rows are in, the `lastPlace` of the newest standing. */
  readonly place: number;
  readonly waiting: readonly Row[];
  readonly wait: Wait;
  readonly earlier: number;
  readonly working: Run | null;
  readonly last: Run | null;
  readonly writing: readonly PartInWriting[];
  readonly anewAfter: number;
}

type PlacedRow = Row & { readonly place: number };

/** A conversation of which nothing is known yet. */
export function beginThread(id: string | null): ThreadState {
  return {
    id,
    thread: null,
    rows: [],
    isRead: false,
    hasOlder: false,
    place: 0,
    waiting: [],
    wait: "none",
    earlier: 0,
    working: null,
    last: null,
    writing: [],
    anewAfter: 0,
  };
}

/** Takes in what `follow` told. The very same state comes back when it says nothing new. */
export function takeNews(state: ThreadState, news: News): ThreadState {
  switch (news.kind) {
    case "standing":
      return changed(state, {
        thread: news.thread,
        working: news.working,
        last: news.last,
        wait: news.wait,
        waiting: news.waiting,
        earlier: news.earlier,
        anewAfter: news.anewAfter,
        place: state.isRead ? state.place : news.lastPlace,
        writing: standingParts(state.writing, news.working),
      });
    case "row":
      return takeRow(state, news.row, news.finishedPart);
    case "words":
      return changed(state, { writing: joinWords(state.writing, news.words) });
    default:
      return state;
  }
}

/**
 * Puts in rows that were read from the list, in whatever order they come.
 * One that stands already stays as it is, because what `follow` told is newer.
 * `isAll` says that no row is older than these.
 */
export function putOlder(
  state: ThreadState,
  rows: readonly Row[],
  isAll: boolean,
): ThreadState {
  const placed = rows.filter(hasPlace);
  const places = placed.map((row) => row.place);
  const lowest = Math.min(...places);
  // A row below them would hide that those between were never read.
  const next =
    isAll || placed.length === 0
      ? [...state.rows]
      : state.rows.filter((each) => hasPlace(each) && each.place >= lowest);
  for (const row of placed)
    if (!next.some((each) => isSameRow(each, row))) next.push(row);

  return changed(state, {
    rows: byPlace(next),
    isRead: true,
    hasOlder: !isAll,
    place: Math.max(state.place, ...places),
    waiting: state.waiting.filter(
      (each) => !placed.some((row) => row.id === each.id),
    ),
  });
}

/** Lets the oldest rows go until `most` are left. They come back when they are read again. */
export function keepNewest(state: ThreadState, most: number): ThreadState {
  const tooMany = state.rows.length - most;
  if (tooMany <= 0) return state;
  return changed(state, { rows: state.rows.slice(tooMany), hasOlder: true });
}

/** The place to come back with after a break; null: begin from now, because the first rows are not in yet. */
export function placeOf(state: ThreadState): number | null {
  return state.isRead ? state.place : null;
}

function takeRow(
  state: ThreadState,
  row: Row,
  finishedPart: number,
): ThreadState {
  const writing = finishParts(state.writing, finishedPart);
  // What waits is told by the standing alone.
  if (!hasPlace(row)) return changed(state, { writing });

  return changed(state, {
    rows: isBeforeGap(state, row)
      ? state.rows
      : byPlace([...state.rows.filter((each) => !isSameRow(each, row)), row]),
    place: Math.max(state.place, row.place),
    waiting: state.waiting.filter((each) => each.id !== row.id),
    writing,
  });
}

/** Whether the row would stand alone in front of rows that were not read. It comes when they are read. */
function isBeforeGap(state: ThreadState, row: PlacedRow): boolean {
  if (!state.isRead || !state.hasOlder) return false;
  if (state.rows.some((each) => isSameRow(each, row))) return false;
  const lowest = state.rows.find(hasPlace);
  return lowest !== undefined && row.place < lowest.place;
}

function hasPlace(row: Row): row is PlacedRow {
  return row.place !== null;
}

function isSameRow(one: Row, other: Row): boolean {
  return one.id === other.id || one.place === other.place;
}

function byPlace(rows: readonly Row[]): readonly Row[] {
  return rows.toSorted((one, other) => (one.place ?? 0) - (other.place ?? 0));
}

/** The state with these fields. One that says the same as before keeps its old object, and so does the state when all of them do. */
function changed(
  state: ThreadState,
  fields: Partial<ThreadState>,
): ThreadState {
  const before = new Map<string, unknown>(Object.entries(state));
  const other = Object.entries(fields).filter(
    ([name, value]) => !saysTheSame(before.get(name), value),
  );
  return other.length === 0
    ? state
    : { ...state, ...Object.fromEntries(other) };
}

/** Two dates by their time, lists and objects field by field, everything else by itself. */
function saysTheSame(one: unknown, other: unknown): boolean {
  if (Object.is(one, other)) return true;
  if (!isObject(one) || !isObject(other)) return false;
  if (one instanceof Date || other instanceof Date)
    return (
      one instanceof Date &&
      other instanceof Date &&
      Object.is(one.getTime(), other.getTime())
    );
  if (Array.isArray(one) !== Array.isArray(other)) return false;
  const names = Object.keys(one);
  return (
    names.length === Object.keys(other).length &&
    names.every(
      (name) =>
        Object.hasOwn(other, name) && saysTheSame(one[name], other[name]),
    )
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
