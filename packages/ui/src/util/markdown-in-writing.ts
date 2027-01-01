/** The signs that open a block of code, or close one. */
const FENCE = /^(?:`{3,}|~{3,})/;
/** The end of a block of code that has only begun. */
const FENCE_SIGNS = /^\s*(?:`+|~+)$/;
/** A line of nothing but marks, a number that may be a list's, a box to tick: what they open is not there yet. */
const LONE_MARKS: readonly RegExp[] = [
  /^[-+*=_~#>|:\s]*$/,
  /^[\s>]*\d{1,9}[.)]?\s*$/,
  /^[\s>]*(?:[-+*]|\d{1,9}[.)])\s+\[[ x]?\]?\s*$/i,
];
/** A line that begins a block of its own: a row of a list, a heading, a quote, a row of a table. */
const BEGINS_BLOCK = /^\s*(?:(?:[-+*]|\d{1,9}[.)]|#{1,6})\s|[>|])/;
const HEADING = /^\s{0,3}#{1,6}\s/;
const ROW = /^\s*\|/;

/** A run of one sign, a bracket, a sign that was made harmless, or the words between them. */
const PART = /\\[^]?|([`*_~])\1*|!?\[|[^\\`*_~![<]+|[^]/y;
const LABEL = /[^[\]]*/y;
/** Behind the words of a link: the address it leads to, a title if it has one, and its end. */
const ADDRESS = /^\]\((?:[^\s()]|\([^\s()]*\))*/;
const TITLE = /^\s+(?:"[^"]*"|'[^']*')/;
const LINK_END = /^\s*\)/;
/** The same, as far as it was written. */
const TARGET_BEGUN: readonly RegExp[] = [
  /^\]?$/,
  /^\]\(\S*$/,
  /^\]\(\S*\s+(?:"[^"]*"?|'[^']*'?)?$/,
];
const TAG_BEGUN = /^<\/?(?:[a-z]{1,10}|br\s*\/)?$/i;

const WORD_SIGN = /[\p{L}\p{N}]/u;
const DIGIT = /\p{N}/u;
/** What a run of signs opens, the outermost first. */
const OPENED: ReadonlyMap<string, readonly string[]> = new Map([
  ["*", ["*"]],
  ["**", ["**"]],
  ["***", ["**", "*"]],
  ["_", ["_"]],
  ["__", ["__"]],
  ["___", ["__", "_"]],
  ["~~", ["~~"]],
]);

/** A mark that was opened, and where the words behind it begin. */
interface OpenMark {
  readonly mark: string;
  readonly from: number;
}

/**
 * MARKDOWN THAT IS STILL BEING WRITTEN, AS FAR AS IT CAN BE SHOWN. A mark that has only begun reads as something
 * else than it will be: two stars, a bracket, a line under a line that makes a heading of it, a row of a table
 * that is no table yet. So a mark waits until it is known what it is, and one that was opened is closed here:
 * what is bold in the end is bold from its first letter on, and a link stands as its words until it leads
 * somewhere.
 *
 * It is only for the eye, and only until the whole is there, which is drawn as it was written.
 */
export function shownSoFar(source: string): string {
  const lines = source.split("\n");
  if (isInCode(lines))
    return FENCE_SIGNS.test(lastOf(lines)) ? withoutLast(lines) : source;
  if (fenceOf(lastOf(lines)) !== "") return withoutLast(lines);
  const begun = withoutLoneMark(withoutTableBegun(lines));
  const from = lastBlock(begun);
  const block = begun.slice(from).join("\n");
  // In a row of a table only the last cell is still being written.
  const cell = ROW.test(block) ? block.lastIndexOf("|") + 1 : 0;
  const drawn =
    block.slice(0, cell) + new WordsInWriting(block.slice(cell)).draw();
  return withoutLoneMark([...begun.slice(0, from), ...drawn.split("\n")]).join(
    "\n",
  );
}

function lastOf(lines: readonly string[]): string {
  return lines[lines.length - 1] ?? "";
}

function withoutLast(lines: readonly string[]): string {
  return lines.slice(0, -1).join("\n");
}

/** The signs of a line that opens a block of code or closes one. Any other line has none. */
function fenceOf(line: string): string {
  const signs = FENCE.exec(line.trimStart())?.[0] ?? "";
  return line.trimStart().slice(signs.length).includes("`") ? "" : signs;
}

/** The last line stands in a block of code that no line has closed. */
function isInCode(lines: readonly string[]): boolean {
  let open = "";
  for (const line of lines.slice(0, -1)) {
    const signs = fenceOf(line);
    if (open === "") open = signs;
    else if (signs.startsWith(open) && line.trim() === signs) open = "";
  }
  return open !== "";
}

function withoutLoneMark(lines: readonly string[]): readonly string[] {
  const last = lastOf(lines);
  return LONE_MARKS.some((marks) => marks.test(last))
    ? [...lines.slice(0, -1), ""]
    : lines;
}

/** The first row of a table is one only by the line of dashes under it: both wait until that line is written. */
function withoutTableBegun(lines: readonly string[]): readonly string[] {
  const end = lastOf(lines) === "" ? lines.length - 1 : lines.length;
  let from = end;
  while (from > 0 && ROW.test(lines[from - 1])) from -= 1;
  const rows = end - from;
  const isTable = rows > 2 || (rows === 2 && end < lines.length);
  return rows === 0 || isTable ? lines : [...lines.slice(0, from), ""];
}

/** Where the block begins that the last line belongs to: a mark is closed in the block it was opened in. */
function lastBlock(lines: readonly string[]): number {
  let from = lines.length - 1;
  while (from > 0 && !BEGINS_BLOCK.test(lines[from]) && goesOn(lines[from - 1]))
    from -= 1;
  return from;
}

/** The line behind this one may belong to the same block. */
function goesOn(line: string): boolean {
  return line.trim() !== "" && !HEADING.test(line);
}

/** The words of one block, from its beginning to where they are written now. */
class WordsInWriting {
  private readonly words: string;
  private at = 0;
  private end: number;
  private drawn = "";
  /** What was opened and not closed yet, the outermost first. */
  private readonly open: OpenMark[] = [];

  constructor(words: string) {
    this.words = words;
    this.end = words.length;
  }

  draw(): string {
    while (this.at < this.end) {
      PART.lastIndex = this.at;
      const part = PART.exec(this.words)?.[0] ?? "";
      this.read(part.slice(0, this.end - this.at));
    }
    return this.open.length === 0 ? this.drawn : this.closed();
  }

  private read(part: string): void {
    if (part.startsWith("`")) this.readCode(part);
    else if (part.endsWith("[")) this.readLink(part);
    else if (this.waits(part)) this.at = this.end;
    else if (OPENED.has(part)) this.readMark(part);
    else this.take(part);
  }

  /** What it is shows with the next sign: one that makes that harmless, half of a mark, a tag. */
  private waits(part: string): boolean {
    if (part === "<") return TAG_BEGUN.test(this.rest());
    return (part === "\\" || part === "~") && part === this.rest();
  }

  /** Code in a line. When it is not closed yet its words are code all the same. */
  private readCode(signs: string): void {
    const inside = this.rest().slice(signs.length);
    const runs = Array.from(inside.matchAll(/`+/g));
    const close = runs.find(([run]) => run === signs);
    if (close !== undefined) {
      this.take(signs + inside.slice(0, close.index) + signs);
      return;
    }
    // Signs at the very end may be the first of those that close it.
    const last = runs.at(-1);
    const code =
      last !== undefined && inside.endsWith("`")
        ? inside.slice(0, last.index)
        : inside;
    if (code.trim() !== "") this.drawn += signs + code + signs;
    this.at = this.end;
  }

  /** A link that is not written to its end stands as its words. */
  private readLink(bracket: string): void {
    const from = this.at + bracket.length;
    LABEL.lastIndex = from;
    const label = LABEL.exec(this.words)?.[0] ?? "";
    const behind = this.words.slice(from + label.length, this.end);
    const target = targetOf(behind);
    if (target !== "") this.take(bracket + label + target);
    else if (TARGET_BEGUN.some((begun) => begun.test(behind))) {
      this.at = from;
      this.end = from + label.length;
    } else this.take(bracket);
  }

  /** Signs of emphasis: they close what they opened before, and open something with what is left of them. */
  private readMark(signs: string): void {
    const before = this.words[this.at - 1] ?? " ";
    const after = this.words[this.at + signs.length] ?? "";
    this.at += signs.length;
    const left = this.close(signs, before, after);
    // At the end of what is written nobody knows what they begin.
    if (left === "" || after === "") return;
    if (!opens(left, before, after)) {
      this.drawn += left;
      return;
    }
    for (const mark of OPENED.get(left) ?? []) {
      this.drawn += mark;
      this.open.push({ mark, from: this.drawn.length });
    }
  }

  /** Closes as much as these signs can close, and says which of them are left. */
  private close(signs: string, before: string, after: string): string {
    const isInWord = signs.startsWith("_") && WORD_SIGN.test(after);
    if (before.trim() === "" || isInWord) return signs;
    let left = signs;
    for (
      let last = this.open.at(-1);
      last !== undefined;
      last = this.open.at(-1)
    ) {
      if (!left.startsWith(last.mark)) break;
      this.open.pop();
      this.drawn += last.mark;
      left = left.slice(last.mark.length);
    }
    return left;
  }

  /** Whatever is open is closed, and a mark that no word stands behind is not drawn. */
  private closed(): string {
    return this.open.reduceRight(
      (drawn, { mark, from }) =>
        drawn.length <= from
          ? drawn.slice(0, from - mark.length)
          : drawn + mark,
      this.drawn.trimEnd(),
    );
  }

  private take(part: string): void {
    this.drawn += part;
    this.at += part.length;
  }

  private rest(): string {
    return this.words.slice(this.at, this.end);
  }
}

/** What stands behind the words of a link, when it is written to its end. */
function targetOf(behind: string): string {
  const address = ADDRESS.exec(behind)?.[0] ?? "";
  const title = TITLE.exec(behind.slice(address.length))?.[0] ?? "";
  const end =
    LINK_END.exec(behind.slice(address.length + title.length))?.[0] ?? "";
  return address === "" || end === "" ? "" : address + title + end;
}

/** Whether these signs begin something: in `5*3`, in `start_page` and before a space they are only signs. */
function opens(signs: string, before: string, after: string): boolean {
  if (after.trim() === "") return false;
  if (!WORD_SIGN.test(before) || !WORD_SIGN.test(after)) return true;
  return signs.length > 1 && !signs.startsWith("_") && !DIGIT.test(before);
}
