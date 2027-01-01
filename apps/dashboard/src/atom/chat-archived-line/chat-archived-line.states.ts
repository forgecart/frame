import { createElement } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { overTheBar } from "../../sheet/over-the-bar.ts";
import { ChatArchivedLine } from "./chat-archived-line.tsx";

export const states: PartState[] = [
  {
    name: "rest",
    draw: () =>
      overTheBar(
        createElement(ChatArchivedLine, {
          isShown: true,
          onLeft: () => undefined,
        }),
      ),
  },
];
