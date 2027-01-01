import { createElement } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { overTheBar } from "../../sheet/over-the-bar.ts";
import { waitWords } from "../../util/chat-queue-words.util.ts";
import { ChatActivityStrip } from "./chat-activity-strip.tsx";

const text = waitWords("other-run", 1);

export const states: PartState[] = [
  {
    name: "waiting",
    draw: () =>
      overTheBar(
        createElement(ChatActivityStrip, {
          view: text === null ? null : { kind: "waiting", text },
        }),
      ),
  },
];
