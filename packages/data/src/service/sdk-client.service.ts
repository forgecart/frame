import { DataFault } from "../fault.ts";
import type { Session } from "../person/person.ts";

/**
 * What still asks after the person has signed out is refused for want of a
 * session. On the page to sign in that is no news, so no message is shown for it.
 */
export function isRefusedSignedOut(
  fault: unknown,
  session: Session | null,
): boolean {
  return (
    fault instanceof DataFault && fault.kind === "refused" && session === null
  );
}
