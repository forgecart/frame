import type { Run } from "./chats.ts";

/** The code of a run that ended because the month's work is used up. */
export const MONTH_USED_UP = "agent_run.month_used_up";

const STOPPED_BY_PERSON = "agent_run.stopped_by_person";

const STOPPED = "Stopped. What was changed until then stays changed.";

/** What stands for a reason that this page does not know. */
const NOT_FINISHED = "The agent could not finish this.";

/** What stands for each code that ends a run, in the engine's own words. */
const sentences: ReadonlyMap<string, string> = new Map([
  ["agent_run.failed", NOT_FINISHED],
  [
    "agent_run.reason_unknown",
    "The agent could not finish this, and gave a reason that this version does not know.",
  ],
  [
    "agent_run.program_died",
    "The agent's work broke off twice through a fault of ours. What it had changed until then stays changed. Send a new message to go on.",
  ],
  [
    "agent_run.hung",
    "The agent did not get any further, so its work was ended. What it had changed until then stays changed. Send a new message to go on.",
  ],
  [
    "agent_run.nobody_took_it",
    "The agent could not go to work, through a fault of ours. Send your message again.",
  ],
  [
    "agent_run.workspace_not_ready",
    "The shop's workspace was not ready in time, so the agent could not begin. Send the message again in a moment.",
  ],
  [
    "agent_run.month_not_set",
    "The agent cannot work yet: no limit for its month is set. The cause is on our side.",
  ],
  [
    "agent_run.chat_archived",
    "The conversation was archived, so the agent stopped. What it had changed until then stays changed.",
  ],
  [
    "agent_run.chat_deleted",
    "The conversation was deleted, so the agent stopped. What it had changed until then stays changed.",
  ],
  ["identity.sign_in_ended", "The person who asked is no longer signed in."],
  ["identity.not_a_member", "The caller does not work in this channel."],
  [
    "identity.channel_mismatch",
    "This credential is for another channel than the one the call names.",
  ],
  [
    "tenancy.package_off",
    "The package of this shop is off, so nothing can be edited or published in it. What is published stays open. Write to us to have it switched on.",
  ],
]);

/** What a person reads about the end of a run; null where nothing is to be said. */
export function endWordsOf(run: {
  state: Run["state"];
  code: string | null;
  endAt: Date | null;
}): string | null {
  const { state, code, endAt } = run;
  if (state !== "failed" && state !== "stopped") return null;
  if (state === "stopped" && (code === null || code === STOPPED_BY_PERSON))
    return STOPPED;
  if (code === MONTH_USED_UP)
    return monthUsedUp(endAt === null ? null : dayOf(nextMonthOf(endAt)));
  return (code === null ? undefined : sentences.get(code)) ?? NOT_FINISHED;
}

/** A day as a person reads it: `February 1, 2027`. */
export function dayOf(day: Date): string {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(day);
}

/** The first moment of the month after this one, in UTC. */
export function nextMonthOf(end: Date): Date {
  return new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 1));
}

/** The sentence of a month that is used up. `again` is the day on which it goes on; null where nobody knows it. */
export function monthUsedUp(again: string | null): string {
  const goesOn = again === null ? "" : ` It goes on on ${again}.`;
  return `The agent has used up its work for this month.${goesOn} Your dashboard and your site are not affected. Write to us if you need it sooner.`;
}
