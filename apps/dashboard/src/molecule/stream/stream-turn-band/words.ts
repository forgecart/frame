import { english } from "@frame/ui/words/words.ts";

export const words = english({
  backToTop: (title: string) => `Back to the top of ${title}`,
  actions: (title: string) => `${title} actions`,
});
