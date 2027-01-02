import { english } from "@frame/ui/words/words.ts";

export const words = english({
  picture: (place: number, count: number) => `Picture ${place} of ${count}`,
});
