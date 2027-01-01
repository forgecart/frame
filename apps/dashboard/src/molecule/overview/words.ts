import { english } from "@frame/ui/words/words.ts";

export const words = english({
  loading: (name: string) => `${name} — loading`,
  rows: "Rows",
  rowActions: "Row actions",
});
