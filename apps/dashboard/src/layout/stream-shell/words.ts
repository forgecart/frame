import { NAME } from "@frame/ui/name.ts";
import { english } from "@frame/ui/words/words.ts";

export const words = english({
  unconfirmed: "Couldn't confirm your session.",
  unconfirmedHint: `You're still signed in, but ${NAME} didn't answer. Check your connection, then try again.`,
});
