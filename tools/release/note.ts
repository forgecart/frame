// The note of a change: what it means for a project that exists already, in a few public sentences.
// It is a file `release/changes/<word>.md`, for example:
//
//   what: The list of orders has its own folder.
//   why: One file held the list and the page of an order, and both grew.
//   see: Your project has a file in `apps/dashboard/src/custom` that imports `orders.ts`.
//   security: yes
//   moved: `apps/dashboard/src/orders.ts` -> `apps/dashboard/src/orders/list.ts`
//   gone: `apps/dashboard/src/orders-old.ts`
//
//   Free text may follow after an empty line.
//
// - `what`, `why` and `see` stand once each. `see` says how somebody sees whether the change matters to their project.
// - `security: yes` stands there when the change closes a hole, and is left away otherwise.
// - `moved` and `gone` have one line for each file. Put a path between backticks:
//   without them prettier takes the underscores of a name such as `__parts__` for bold text and writes it anew.
//
// When nobody has to know of the change, the file has one line alone:
//
//   none: Only a comment changed.

export type Note =
  | {
      what: string;
      why: string;
      see: string;
      security: boolean;
      moved: { from: string; to: string }[];
      gone: string[];
      text: string;
    }
  | { none: string };

const WANTED = ["what", "why", "see"] as const;
const WORDS = [...WANTED, "security", "moved", "gone", "none"];

/** A path without the backticks around it, or nothing when there is no path or a backtick is left. */
function pathOf(text: string): string | undefined {
  const path = text.trim().replace(/^`(.*)`$/, "$1");
  return path === "" || path.includes("`") ? undefined : path;
}

/** Reads a note. An error begins with the path and the line of the fault. */
export function readNote(path: string, text: string): Note {
  const refuse = (line: number, why: string): never => {
    throw new Error(`${path}:${line}: ${why}`);
  };
  const lines = text.split(/\r?\n/);
  const empty = lines.findIndex((line) => line.trim() === "");
  const end = empty === -1 ? lines.length : empty;

  const once = new Map<string, string>();
  const moved: { from: string; to: string }[] = [];
  const gone: string[] = [];
  for (const [index, line] of lines.slice(0, end).entries()) {
    const at = index + 1;
    const match = /^([^\s:]+):(?:\s(.*))?$/.exec(line);
    if (match === null)
      return refuse(at, "a line has the form `<word>: <text>`");
    const word = match[1];
    const said = (match[2] ?? "").trim();
    if (!WORDS.includes(word)) refuse(at, `nobody knows the word \`${word}\``);
    if (said === "") refuse(at, `\`${word}\` has no text behind it`);
    if (once.has(word)) refuse(at, `\`${word}\` stands twice`);
    if (once.has("none") || (word === "none" && index > 0))
      refuse(at, "`none` stands alone");
    if (word === "moved") {
      const paths = said.split(" -> ").map(pathOf);
      const [from, to] = paths;
      if (paths.length !== 2 || from === undefined || to === undefined)
        return refuse(at, "`moved` has the form `<from> -> <to>`");
      moved.push({ from, to });
    } else if (word === "gone") {
      gone.push(pathOf(said) ?? refuse(at, "`gone` names one path"));
    } else {
      if (word === "security" && said !== "yes")
        refuse(at, "`security` has no other text than `yes`");
      once.set(word, said);
    }
  }

  const none = once.get("none");
  if (none !== undefined) {
    const more = lines.findIndex((line, at) => at >= end && line.trim() !== "");
    if (more !== -1) refuse(more + 1, "`none` stands alone");
    return { none };
  }
  const [what, why, see] = WANTED.map(
    (word) => once.get(word) ?? refuse(1, `\`${word}\` is missing`),
  );
  return {
    what,
    why,
    see,
    security: once.has("security"),
    moved,
    gone,
    text: lines.slice(end).join("\n").trim(),
  };
}
