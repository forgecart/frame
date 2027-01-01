// React puts a text on the page as plain text, so nothing in it can run.
// Only code that goes around React hands a text to the browser as HTML, and such a text can bring a program with it.
// This check reads the code with the parser of TypeScript and refuses the names that do so.
// A name that is put together while the code runs is not found.
//
//   node tools/check-html.mjs [folder of the repository]

import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import ts from "typescript";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, ".."));

/** The folder that belongs to the merchant. */
const CUSTOM = "apps/dashboard/src/custom/";

/** The attributes, properties and methods that read a text as HTML. */
const NAMES = new Set([
  "dangerouslySetInnerHTML",
  "innerHTML",
  "outerHTML",
  "insertAdjacentHTML",
  "setHTMLUnsafe",
  "createContextualFragment",
  "srcDoc",
  "srcdoc",
]);

/** The names a document goes by, and its methods that read a text as HTML. */
const DOCUMENTS = new Set(["document", "ownerDocument", "contentDocument"]);
const WRITES = new Set(["write", "writeln"]);

/** `node` without the brackets and the words for TypeScript around it. */
const bare = (node) =>
  ts.skipOuterExpressions(node, ts.OuterExpressionKinds.All);

/** The node that says the last name of `node`: `c` in `a.b.c`, in `a.b["c"]` and in `c`. */
function lastNameOf(node) {
  if (ts.isPropertyAccessExpression(node)) return node.name;
  if (ts.isElementAccessExpression(node)) return bare(node.argumentExpression);
  return node;
}

/** The name that `node` reads a text as HTML with, and where it stands, if it does so. */
function htmlIn(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node))
    return NAMES.has(node.text) ? { name: node.text, at: node } : undefined;
  if (!ts.isCallExpression(node)) return undefined;
  const called = bare(node.expression);
  if (
    !ts.isPropertyAccessExpression(called) &&
    !ts.isElementAccessExpression(called)
  )
    return undefined;
  const method = lastNameOf(called);
  const owner = lastNameOf(bare(called.expression));
  return WRITES.has(method.text) && DOCUMENTS.has(owner.text)
    ? { name: `${owner.text}.${method.text}`, at: method }
    : undefined;
}

/** The faults of one file, one line for each. */
function faultsOf(file) {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(root, file), "utf8"),
    ts.ScriptTarget.Latest,
  );
  const faults = new Set();
  const visit = (node) => {
    const html = htmlIn(node);
    if (html !== undefined) {
      const { line } = source.getLineAndCharacterOfPosition(
        html.at.getStart(source),
      );
      faults.add(
        `${file}:${line + 1} ${html.name} reads a text as HTML. Put the text in as a child.`,
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...faults];
}

const files = globSync("{apps,packages}/*/src/**/*.{ts,tsx}", { cwd: root })
  .filter((file) => !/\.test\.tsx?$/.test(file) && !file.startsWith(CUSTOM))
  .sort();
if (files.length === 0) {
  console.error("There is no file to look for HTML in.");
  process.exit(1);
}
const faults = files.flatMap(faultsOf);
if (faults.length > 0) {
  console.error(faults.join("\n"));
  process.exit(1);
}
console.log(`${files.length} files, and none of them reads a text as HTML.`);
