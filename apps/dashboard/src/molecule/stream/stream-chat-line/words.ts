import { english } from "@frame/ui/words/words.ts";

export const words = english({
  you: (age: string) => `You · ${age}`,
  assistant: (age: string) => `Assistant · ${age}`,
});
