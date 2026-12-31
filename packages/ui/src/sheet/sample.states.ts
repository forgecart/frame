import type { PartState } from "./part-state.ts";

/** Stands in until the first real part has its states, and goes then. */
export const states: PartState[] = [
  { name: "one-line", draw: () => "A state made of text" },
  {
    name: "two-lines",
    wholePage: true,
    draw: () =>
      "A state made of more text than one line of the narrowest window holds",
  },
];
