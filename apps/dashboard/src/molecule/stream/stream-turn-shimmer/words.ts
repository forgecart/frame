import { english } from "@frame/ui/words/words.ts";

export const words = english({
  // The name of the other page stands between these two.
  notDrawn: "This page is not drawn:",
  sharesData:
    "is open with what you typed into it, and the two share their data.",
  goTo: (name: string) => `Go to ${name}`,
  drawInstead: "Open this page and drop what I typed there",
});
