import assert from "node:assert/strict";
import { test } from "node:test";

import { readNote } from "./note.ts";

const path = "release/changes/one.md";
const three = ["what: One.", "why: Two.", "see: Three."];

test("FRLS-0005 a note says what, why and how to see it, or the reason why there is nothing to say", () => {
  assert.deepEqual(
    readNote(
      path,
      `what: The list has its own folder.
why: One file held two things: the list and the page.
see: Your project imports \`list.ts\`.
security: yes
moved: apps/a/list.ts -> apps/a/list/list.ts
moved: \`apps/a/__parts__/x.ts\` -> \`apps/a/list/(all)/x.ts\`
gone: apps/a/old.ts
gone: \`apps/a/__parts__/old.ts\`

The first line.

what: is free text here.
`,
    ),
    {
      what: "The list has its own folder.",
      why: "One file held two things: the list and the page.",
      see: "Your project imports `list.ts`.",
      security: true,
      moved: [
        { from: "apps/a/list.ts", to: "apps/a/list/list.ts" },
        { from: "apps/a/__parts__/x.ts", to: "apps/a/list/(all)/x.ts" },
      ],
      gone: ["apps/a/old.ts", "apps/a/__parts__/old.ts"],
      text: "The first line.\n\nwhat: is free text here.",
    },
  );
  assert.deepEqual(readNote(path, `${three.join("\n")}\n`), {
    what: "One.",
    why: "Two.",
    see: "Three.",
    security: false,
    moved: [],
    gone: [],
    text: "",
  });
  assert.deepEqual(readNote(path, "none: Only a comment changed.\n"), {
    none: "Only a comment changed.",
  });

  const none = "none: Only a comment changed.";
  const rows: [line: number, names: string, lines: string[]][] = [
    // One of the three is missing.
    [1, "what", [three[1], three[2]]],
    [1, "why", [three[0], three[2]]],
    [1, "see", [three[0], three[1], "", three[2]]],
    [1, "what", [""]],
    // A word that stands twice.
    [4, "what", [...three, "what: Again."]],
    [5, "security", [...three, "security: yes", "security: yes"]],
    [2, "none", [none, none]],
    // A line of another form, a word that nobody knows, and one without a text.
    [4, "<word>: <text>", [...three, "and more of it"]],
    [1, "<word>: <text>", ["what:One.", ...three.slice(1)]],
    [4, "colour", [...three, "colour: red"]],
    [1, "What", ["What: One.", ...three.slice(1)]],
    [2, "why", [three[0], "why:", three[2]]],
    [2, "why", [three[0], "why:  ", three[2]]],
    [1, "none", ["none:"]],
    [4, "security", [...three, "security: no"]],
    // A move without two paths.
    [4, "moved", [...three, "moved: a.ts"]],
    [4, "moved", [...three, "moved: a.ts->b.ts"]],
    [4, "moved", [...three, "moved: a.ts -> "]],
    [4, "moved", [...three, "moved: a.ts -> b.ts -> c.ts"]],
    [5, "moved", [...three, "gone: c.ts", "moved: `a.ts -> b.ts`"]],
    [4, "gone", [...three, "gone: ``"]],
    // `none` beside anything else.
    [4, "none", [...three, none]],
    [2, "none", [none, three[0]]],
    [2, "none", [none, "gone: a.ts"]],
    [3, "none", [none, "", "More of it."]],
  ];
  for (const [line, names, lines] of rows) {
    assert.throws(
      () => readNote(path, lines.join("\n")),
      (error: Error) =>
        error.message.startsWith(`${path}:${line}: `) &&
        error.message.includes(`\`${names}\``),
      lines.join("\n"),
    );
  }
});
