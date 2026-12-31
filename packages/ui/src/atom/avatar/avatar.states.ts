import { createElement } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { Avatar } from "./avatar.tsx";

export const states: PartState[] = [
  {
    name: "two-words",
    draw: () => createElement(Avatar, { name: "Mira Sample" }),
  },
  {
    name: "one-word",
    draw: () => createElement(Avatar, { name: "Mira", size: 64 }),
  },
  { name: "no-name", draw: () => createElement(Avatar) },
  {
    name: "quiet",
    draw: () =>
      createElement(Avatar, { name: "Mira van Sample", size: 28, quiet: true }),
  },
];
