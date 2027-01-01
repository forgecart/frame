/** Short names that are not written as words, as they are printed. */
const PRINTED: ReadonlyMap<string, string> = new Map([
  ["acf", "ACF"],
  ["api", "API"],
  ["cli", "CLI"],
  ["csv", "CSV"],
  ["gdpr", "GDPR"],
  ["github", "GitHub"],
  ["id", "ID"],
  ["pdf", "PDF"],
  ["roas", "ROAS"],
  ["seo", "SEO"],
  ["sku", "SKU"],
  ["tiktok", "TikTok"],
  ["ui", "UI"],
  ["url", "URL"],
  ["xml", "XML"],
]);

/** A name of the code as its words, in small letters: `HeroSection`, `hero-section` and `hero_section` are the same two. */
export function splitWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[\s_.-]+/)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase());
}

/** The words in one line, each short name as it is printed. */
export function joinWords(words: readonly string[]): string {
  return words.map((word) => PRINTED.get(word) ?? word).join(" ");
}
