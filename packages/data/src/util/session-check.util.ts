import { DataFault } from "../fault.ts";
import { SessionCheckOutcome } from "../type/auth.types.ts";

/**
 * What a failed read of a session check means. Both reads of a check, of the
 * session and of the person, decide through it, so the two can never disagree
 * about what ends a session.
 *
 * Only `refused` ends it. Every other failure is a check that got no verdict: an
 * answer that came too late, a connection that was lost, a read the page gave up,
 * or an answer that is not a refusal. None of them says anything about the session.
 */
export function classifySessionCheckFailure(
  fault: unknown,
): Exclude<SessionCheckOutcome, "CONFIRMED"> {
  if (fault instanceof DataFault && fault.kind === "refused")
    return SessionCheckOutcome.REFUSED;
  return SessionCheckOutcome.UNCONFIRMED;
}
