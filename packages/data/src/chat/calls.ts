import type { Row } from "./chats.ts";
import type { ThreadState } from "./thread.ts";

/** What stands in a failed result when nobody knows whether the tool ran. */
export const NOT_KNOWN = "It is not known whether this ran.";

export interface CallStand {
  readonly how: "running" | "done" | "failed" | "unfinished";
  /** The row that settled it; null while none has. */
  readonly result: Row | null;
}

/**
 * How each use of a tool stands, by the id of the row of the call.
 * A result settles the earliest call before it that has its `callId` and its
 * run and no result yet. One whose call is not among the rows settles none.
 */
export function callsOf(state: ThreadState): ReadonlyMap<string, CallStand> {
  const calls = new Map<string, CallStand>();
  let open: readonly Row[] = [];
  for (const row of state.rows) {
    if (row.kind === "call") {
      open = [...open, row];
      calls.set(row.id, { how: openHow(state, row), result: null });
    }
    if (row.kind !== "result" || row.callId === null) continue;
    const call = open.find(
      (each) => each.callId === row.callId && each.runId === row.runId,
    );
    if (call === undefined) continue;
    open = open.filter((each) => each !== call);
    calls.set(call.id, { how: settledHow(row), result: row });
  }
  return calls;
}

/** A call without a result runs only while its run works. */
function openHow({ working }: ThreadState, call: Row): CallStand["how"] {
  const works =
    working !== null &&
    working.id === call.runId &&
    (working.state === "working" || working.state === "stopping");
  return works ? "running" : "unfinished";
}

function settledHow(result: Row): CallStand["how"] {
  if (!result.failed) return "done";
  return result.text === NOT_KNOWN ? "unfinished" : "failed";
}
