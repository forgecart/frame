import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const tool = join(import.meta.dirname, "check-html.mjs");

const NAMES = [
  "dangerouslySetInnerHTML",
  "innerHTML",
  "outerHTML",
  "insertAdjacentHTML",
  "setHTMLUnsafe",
  "createContextualFragment",
  "srcDoc",
  "srcdoc",
];

/** Lines of code with the fault that each of them holds. */
const FAULTS = [
  ...NAMES.flatMap((name) =>
    [
      `export const attribute = <iframe ${name}={text} />;`,
      `element.${name} = text;`,
      `read(element?.${name});`,
      `element["${name}"](text);`,
      `element[\`${name}\`] = text;`,
      `export const spread = <div {...{ ${name}: text }} />;`,
      `export const quoted = <div {...{ "${name}": text }} />;`,
      `createElement("iframe", { ${name}: text });`,
      `element.setAttribute("${name}", text);`,
    ].map((line) => [line, name]),
  ),
  ["document.write(text);", "document.write"],
  ["document.writeln(text);", "document.writeln"],
  ["window.document.write(text);", "document.write"],
  ['window["document"]["write"](text);', "document.write"],
  ["element.ownerDocument.write(text);", "ownerDocument.write"],
  ["frame.contentDocument?.writeln(text);", "contentDocument.writeln"],
  ["frame.contentDocument!.write(text);", "contentDocument.write"],
  ["(document as Document).write(text);", "document.write"],
];

const CODE = FAULTS.map(([line]) => line);

/** Runs the check on a small repository that holds these files, each given by its lines. */
function check(t, files) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "frame-html-")));
  t.after(() => rmSync(root, { recursive: true }));
  for (const [path, lines] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), lines.join("\n"));
  }
  return spawnSync(process.execPath, [tool, root], { encoding: "utf8" });
}

/** The line that names a fault. */
const fault = (place, name) =>
  `${place} ${name} reads a text as HTML. Put the text in as a child.`;

test("CPNL-0111 each way to read a text as HTML is refused with its file and its line", (t) => {
  const files = [
    "apps/dashboard/src/molecule/part/part.tsx",
    "packages/data/src/part.tsx",
    "packages/ui/src/atom/part/part.tsx",
  ];
  const run = check(t, {
    ...Object.fromEntries(files.map((file) => [file, CODE])),
    "packages/ui/src/util/part.util.ts": [
      "export const show = (element: Element, text: string) => {",
      "  element",
      "    .innerHTML = text;",
      "};",
    ],
  });
  assert.deepEqual(run.stderr.trimEnd().split("\n"), [
    ...files.flatMap((file) =>
      FAULTS.map(([, name], index) => fault(`${file}:${index + 1}`, name)),
    ),
    fault("packages/ui/src/util/part.util.ts:3", "innerHTML"),
  ]);
  assert.equal(run.status, 1);
});

test("the merchant's own folder, a test and a comment may name them", (t) => {
  const run = check(t, {
    "apps/dashboard/src/custom/reports/reports.tsx": CODE,
    "apps/dashboard/src/part.test.tsx": CODE,
    "packages/ui/src/part.test.ts": ["element.innerHTML = text;"],
    "packages/ui/src/part.tsx": [
      "// element.innerHTML = text; document.write(text);",
      "/** Never {@link innerHTML}, and no srcDoc. */",
      "export const Part = ({ text }) => (",
      '  <p title="What innerHTML does">',
      "    {/* dangerouslySetInnerHTML */}",
      "    {`${text} is no srcdoc`}",
      "  </p>",
      ");",
      "answer.write(text);",
      "document.answer.write(text);",
      "write(text);",
      "document.querySelector(text);",
    ],
  });
  assert.equal(run.stderr, "");
  assert.equal(run.stdout, "1 files, and none of them reads a text as HTML.\n");
  assert.equal(run.status, 0);
});

test("a folder that only begins like the merchant's is not left out", (t) => {
  const run = check(t, {
    "apps/dashboard/src/customer/part.ts": ["element.innerHTML = text;"],
    "apps/storefront/src/custom/part.ts": ["element.innerHTML = text;"],
  });
  assert.equal(
    run.stderr,
    `${fault("apps/dashboard/src/customer/part.ts:1", "innerHTML")}\n` +
      `${fault("apps/storefront/src/custom/part.ts:1", "innerHTML")}\n`,
  );
  assert.equal(run.status, 1);
});

test("no code of this repository reads a text as HTML, and the checks look for it", () => {
  const run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.equal(run.stderr, "");
  assert.equal(run.status, 0);

  const { scripts } = JSON.parse(
    readFileSync(join(import.meta.dirname, "../package.json"), "utf8"),
  );
  assert.equal(scripts["check:html"], "node tools/check-html.mjs");
  const steps = scripts.check.split(" && ");
  assert.equal(
    steps[steps.indexOf("pnpm run check:classes") + 1],
    "pnpm run check:html",
  );
});

test("is not green when it has read no file", (t) => {
  const run = check(t, {
    "apps/dashboard/page.tsx": ["export {};"],
    "apps/dashboard/src/custom/page.ts": ["export {};"],
  });
  assert.equal(run.stderr, "There is no file to look for HTML in.\n");
  assert.equal(run.status, 1);
});
