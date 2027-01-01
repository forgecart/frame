import { CHAT_STATES } from "./chat/sample-chats.ts";
import type { Data } from "./data.ts";
import { DOMAIN_STATES } from "./domains/sample.ts";
import { FIRST_STEPS_STATES } from "./first-steps/sample.ts";
import { samplePerson } from "./person/sample.ts";
import { PUBLISH_STATES } from "./publish/sample.ts";
import { sampleShops } from "./shop/sample.ts";

/** The cookie in which a browser names the state it wants. It counts only where sample data is given at all. */
export const SAMPLE_COOKIE = "frame-sample";

/** What a dashboard says that has nothing to ask. */
export const NO_DATA =
  "This dashboard has no engine to ask yet. Start it with FRAME_SAMPLE_DATA=1 to see it with made-up data.";

/**
 * What can be seen with sample data: two people, nobody, a session that is refused,
 * an engine that does not answer, a shop that has no name yet, a person without rights,
 * each way in which a publish can stand, how far a new shop is, how far its own
 * domains are, and how the assistant answers.
 */
const STATES = [
  "signed-in",
  "second-person",
  "signed-out",
  "refused",
  "no-answer",
  "shop-without-name",
  "without-rights",
  ...PUBLISH_STATES,
  ...FIRST_STEPS_STATES,
  ...DOMAIN_STATES,
  ...CHAT_STATES,
] as const;
export type SampleState = (typeof STATES)[number];

/**
 * The state for one request; null where no sample data is given. The word at the
 * start of the server decides and not the cookie: a real person must never see made-up data.
 */
export function sampleStateOf(
  word: string | undefined,
  cookie: string | undefined,
): SampleState | null {
  if (word !== "1") return null;
  return STATES.find((state) => state === cookie) ?? "signed-in";
}

/** Made-up data in one state. */
export function sampleData(state: SampleState): Data {
  return { ...samplePerson(state), ...sampleShops(state) };
}
