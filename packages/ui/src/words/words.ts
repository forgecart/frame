import { createContext, useContext } from "react";

/** A text, or a sentence with a value in it: a function of that value. */
type Texts = Readonly<
  Record<string, string | ((...values: never[]) => string)>
>;

/** The same keys in any language: a text for a text, and for a sentence one of the same values. */
type SameKeys<T extends Texts> = {
  readonly [Key in keyof T]: T[Key] extends (...values: infer Values) => string
    ? (...values: Values) => string
    : string;
};

/** The texts of a part, by language. */
export interface Words<T extends Texts> {
  readonly en: SameKeys<T>;
  readonly [language: string]: SameKeys<T>;
}

/**
 * The words of a part, in the file `words.ts` of its folder. Another language comes beside
 * the English texts and has all of their keys; no component changes for it.
 *
 * @example export const words = english({ saving: "Saving…", left: (days: number) => `${days} days left` });
 */
export function english<T extends Texts>(
  en: T & SameKeys<T>,
  others: Readonly<Record<string, SameKeys<T>>> = {},
): Words<T> {
  return { ...others, en };
}

/** The texts in one language, and in English where the part does not have it. */
export function textsIn<T extends Texts>(
  words: Words<T>,
  language: string,
): SameKeys<T> {
  return Object.hasOwn(words, language) ? words[language] : words.en;
}

/** The language of the interface. Nothing sets another one than English yet. */
export const LanguageContext = createContext("en");

/** The texts of a part in the language of the interface. */
export function useWords<T extends Texts>(words: Words<T>): SameKeys<T> {
  return textsIn(words, useContext(LanguageContext));
}
