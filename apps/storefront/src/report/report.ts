// This file stands in both apps, byte for byte.
// What is told of an error of this app. It is only put together here and sent nowhere.

/** What broke, on which page and in which version of the files. */
export type Report = {
  /** A new one for each report. Left out where `crypto.randomUUID` is missing, as on a page without https. */
  id?: string;
  app: "dashboard" | "storefront";
  /** The version of the files with which the page was made. Left out for 0 and null. */
  live_version?: number;
  message: string;
  page: string;
  stack: string;
  code: string;
  /** Nothing of the page stands any more. */
  blank: boolean;
};

/** How many characters a text may have. */
const LIMITS = { message: 1_000, page: 500, stack: 8_000, code: 100 };

/** How many bytes the whole report may have, as `JSON.stringify` writes it. */
const MOST_BYTES = 16_384;

/** How many causes deep a word for `code` is looked for. */
const MOST_CAUSES = 3;

const UNREADABLE = "An error that cannot be read.";

/** The kinds of the errors that have a fixed word, by the `name` of the error: one class can be loaded twice. */
const WORDS: ReadonlyMap<unknown, ReadonlyMap<unknown, string>> = new Map([
  [
    "EngineError",
    new Map([
      ["unavailable", "unavailable"],
      ["unauthenticated", "unauthenticated"],
      ["internal", "internal"],
      ["denied", "permission_denied"],
      ["busy", "resource_exhausted"],
      ["cancelled", "canceled"],
    ]),
  ],
  [
    "DataFault",
    new Map([
      ["no-answer", "unavailable"],
      ["refused", "unauthenticated"],
    ]),
  ],
]);

/** Blanks that do not end the line, or none. */
const BLANKS = String.raw`[^\S\n]*`;

/** A quote, also one that is written inside of another text in quotes. */
const QUOTE = String.raw`\\*["'\x60]`;

/** What may stand before a secret: blanks and a quote. */
const BEFORE = `(?:${BLANKS}${QUOTE})?${BLANKS}`;

/** A secret: all up to the next blank, quote, comma, `;` or `&`. */
const SECRET = String.raw`[^\s"'\x60,;&]+`;

const BEARER = `(?<!\\p{L})${inAnyCase("bearer")}(?=\\s)`;

function inAnyCase(word: string): string {
  return word.replace(/[a-z]/g, (a) => `[${a.toUpperCase()}${a}]`);
}

/**
 * Finds `secret` behind one of `names` and a `:` or `=`; the first group is what stays. A name begins where no letter
 * stands before it or with a capital letter, so `api_key` and `clientSecret` count and `monkey` does not.
 */
function behind(names: readonly string[], secret: string): RegExp {
  const name = `(?:(?<!\\p{L})|(?=\\p{Lu}))(?:${names.map(inAnyCase).join("|")})`;
  return new RegExp(
    `(${name}(?:${QUOTE})?${BLANKS}[:=]+>?${BEFORE})${secret}`,
    "gu",
  );
}

/** What is taken out of a text and what stands in its place, in this order. */
const TAKEN_OUT: readonly (readonly [RegExp, string])[] = [
  // An e-mail address, also with the `%40` of an address of a page. `next@16.5.3` in the path of a file is none.
  [
    /(?<![\p{L}\p{M}\p{N}._%+!#$*~^'-])('*)(?!')[\p{L}\p{M}\p{N}._%+!#$*~^'-]+(?:@|%40)(?:[\p{L}\p{M}\p{N}-]+\.)+\p{L}[\p{L}\p{M}\p{N}-]+/gu,
    "$1[e-mail]",
  ],
  [behind(["authorization", "cookie"], String.raw`\S.*`), "$1[secret]"],
  // `Bearer` goes too: it would be taken for the secret, and the word behind it would stay.
  [
    behind(
      ["password", "secret", "token", "key"],
      `(?:${BEARER}${BEFORE})?${SECRET}`,
    ),
    "$1[secret]",
  ],
  [new RegExp(`(${BEARER}${BEFORE})${SECRET}`, "gu"), "$1[secret]"],
  // Letters and digits without a break, and both of them. The breaks in an id of the form 8-4-4-4-12 let it stay.
  [/(?<![A-Za-z\d])(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z\d]{32,}/g, "[secret]"],
];

function withoutSecrets(text: string): string {
  return TAKEN_OUT.reduce(
    (left, [form, word]) => left.replace(form, word),
    text,
  );
}

/** The first `most` characters. One that takes two places in a text is one character. */
function cut(text: string, most: number): string {
  return Array.from(text.slice(0, 2 * most))
    .slice(0, most)
    .join("");
}

function bytesOf(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** As many characters from the beginning of `text` as take at most `room` bytes in JSON. */
function cutToBytes(text: string, room: number): string {
  let left = room;
  let end = 0;
  for (const character of text) {
    // Without the two quotes around it.
    left -= bytesOf(character) - 2;
    if (left < 0) return text.slice(0, end);
    end += character.length;
  }
  return text;
}

type Fields = Readonly<Record<string, unknown>>;

/** What was thrown, as something with fields; null for a text, a number, nothing at all and the like. */
function fieldsOf(value: unknown): Fields | null {
  return typeof value === "object" ? (value as Fields | null) : null;
}

/** The word of one error alone; empty where it has none. */
function wordOf(error: Fields): string {
  const word = WORDS.get(error.name)?.get(error.kind);
  if (word !== undefined) return word;
  const code = error.code;
  return typeof code === "string" ? code : "";
}

/** The word of the error or of the first cause that has one. A cause that cannot be read has none. */
function codeOf(error: Fields): string {
  const own = wordOf(error);
  if (own !== "") return own;
  let cause = fieldsOf(error.cause);
  try {
    for (let deep = 1; cause !== null && deep <= MOST_CAUSES; deep += 1) {
      const word = wordOf(cause);
      if (word !== "") return word;
      cause = fieldsOf(cause.cause);
    }
  } catch {
    // The error itself could be read, so its texts are told all the same.
  }
  return "";
}

/** The texts of what was thrown, whatever it was. Reading a field of it can throw too. */
function textsOf(error: unknown): Pick<Report, "message" | "stack" | "code"> {
  try {
    const fields = fieldsOf(error);
    if (fields === null) return { message: String(error), stack: "", code: "" };
    const { message, stack } = fields;
    return {
      message: typeof message === "string" ? message : String(error),
      stack: typeof stack === "string" ? stack : "",
      code: codeOf(fields),
    };
  } catch {
    return { message: UNREADABLE, stack: "", code: "" };
  }
}

/**
 * Puts an error, or whatever else was thrown, into a report: without e-mail addresses, without secrets of a known
 * form, without what stands behind the `?` of the page, and never larger than `MOST_BYTES`.
 */
export function reportOf(
  error: unknown,
  about: {
    app: Report["app"];
    liveVersion: number | null;
    page: string;
    blank: boolean;
  },
): Report {
  const texts = textsOf(error);
  // The types say that it is always there. A page without https has none.
  const id = (globalThis.crypto as Partial<Crypto> | undefined)?.randomUUID?.();
  const report: Report = {
    ...(id === undefined ? {} : { id }),
    app: about.app,
    ...(about.liveVersion ? { live_version: about.liveVersion } : {}),
    message: cut(withoutSecrets(texts.message), LIMITS.message),
    page: cut(withoutSecrets(about.page.replace(/[?#].*$/s, "")), LIMITS.page),
    stack: "",
    code: cut(withoutSecrets(texts.code), LIMITS.code),
    blank: about.blank,
  };
  report.stack = cutToBytes(
    cut(withoutSecrets(texts.stack), LIMITS.stack),
    MOST_BYTES - bytesOf(report),
  );
  return report;
}
