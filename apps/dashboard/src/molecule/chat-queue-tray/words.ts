import { english } from "@frame/ui/words/words.ts";

export const words = english({
  queued: "Queued messages",
  unsent: "Not sent yet",
  files: (count: number) => `${count} ${count === 1 ? "file" : "files"}`,
  takeBack: "Remove queued message",
  takeAway: "Remove message",
  more: (count: number) => `+${count} more`,
  fewer: "Fewer",
});
