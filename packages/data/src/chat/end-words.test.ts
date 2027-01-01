import assert from "node:assert/strict";
import { test } from "node:test";

import type { Run } from "./chats.ts";
import {
  dayOf,
  endWordsOf,
  MONTH_USED_UP,
  monthUsedUp,
  nextMonthOf,
} from "./end-words.ts";

const GENERAL = "The agent could not finish this.";
const STOPPED = "Stopped. What was changed until then stays changed.";

const SENTENCES: readonly (readonly [code: string, sentence: string])[] = [
  ["agent_run.failed", "The agent could not finish this."],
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
];

function wordsOf(
  state: Run["state"],
  code: string | null,
  endAt: Date | null = null,
): string | null {
  return endWordsOf({ state, code, endAt });
}

/** Runs `act` as if the computer stood in this time zone. */
function inZone(zone: string, act: () => void): void {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    act();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

test("CPNL-0013 each code that ends the work has its own sentence", () => {
  assert.equal(SENTENCES.length, 13);
  for (const [code, sentence] of SENTENCES)
    assert.equal(wordsOf("failed", code), sentence);

  const ofTheConversation = SENTENCES.filter(([code]) =>
    code.startsWith("agent_run.chat_"),
  );
  assert.equal(ofTheConversation.length, 2);
  for (const [code, sentence] of ofTheConversation)
    assert.equal(wordsOf("stopped", code), sentence);
});

test("a stop says that the changes stay, a code that is not known gets the general sentence, and work that is done or goes on says nothing", () => {
  assert.equal(wordsOf("stopped", null), STOPPED);
  assert.equal(wordsOf("stopped", "agent_run.stopped_by_person"), STOPPED);

  for (const code of [null, "sample.later_code", "constructor"])
    assert.equal(wordsOf("failed", code), GENERAL);
  assert.equal(wordsOf("stopped", "sample.later_code"), GENERAL);

  const silent = ["waiting", "working", "stopping", "done", "unknown"] as const;
  const codes = [
    null,
    "agent_run.failed",
    "agent_run.stopped_by_person",
    "sample.later_code",
    MONTH_USED_UP,
  ];
  for (const state of silent)
    for (const code of codes) assert.equal(wordsOf(state, code), null);
});

test("CPNL-0014 a month that is used up names the first day of the next one, in every time zone", () => {
  const zones = [
    { zone: "Pacific/Auckland", offset: -780 },
    { zone: "America/Los_Angeles", offset: 480 },
  ];
  for (const { zone, offset } of zones)
    inZone(zone, () => {
      const january = new Date("2027-01-20T10:00:00Z");
      // The zone is really another one.
      assert.equal(january.getTimezoneOffset(), offset);
      assert.equal(
        wordsOf("failed", MONTH_USED_UP, january),
        "The agent has used up its work for this month. It goes on on February 1, 2027. Your dashboard and your site are not affected. Write to us if you need it sooner.",
      );
      assert.equal(
        wordsOf("failed", MONTH_USED_UP, new Date("2027-12-31T23:59:00Z")),
        "The agent has used up its work for this month. It goes on on January 1, 2028. Your dashboard and your site are not affected. Write to us if you need it sooner.",
      );
      assert.equal(
        wordsOf("failed", MONTH_USED_UP, null),
        "The agent has used up its work for this month. Your dashboard and your site are not affected. Write to us if you need it sooner.",
      );

      const february = nextMonthOf(january);
      assert.equal(february.toISOString(), "2027-02-01T00:00:00.000Z");
      assert.equal(dayOf(february), "February 1, 2027");
    });

  assert.equal(
    monthUsedUp("February 1, 2027"),
    wordsOf("failed", MONTH_USED_UP, new Date("2027-01-20T10:00:00Z")),
  );
});
