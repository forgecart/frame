import { english } from "../../words/words.ts";

export const words = english({
  above: (count: number, items: string) =>
    `${count} more ${items} above, scroll up`,
  below: (count: number, items: string) =>
    `${count} more ${items}, scroll down`,
  back: (count: number, items: string) =>
    `${count} earlier ${items}, scroll back`,
  forward: (count: number, items: string) =>
    `${count} more ${items}, scroll forward`,
});
