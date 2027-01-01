// Tailwind does not run the code: it reads the files as text and makes a rule for each whole word that is a class.
// A class that stands directly against a `${…}` is no whole word, so it gets no rule, and nothing says so.
// This check reads the code with the parser of TypeScript and refuses such a class.
//
//   node tools/check-classes.mjs [folder of the repository]

import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import ts from "typescript";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, ".."));

/** How a message writes a value. */
const VALUE = "${…}";

/** What may stand behind a text or a list of classes without making something else of it. */
const METHODS = new Set(["trim", "trimStart", "trimEnd", "filter", "join"]);

/** The name of an attribute, a property or a constant, where it is written out. */
function nameOf({ name }) {
  return ts.isIdentifier(name) || ts.isStringLiteral(name)
    ? name.text
    : undefined;
}

/** What `node` gives to a name that holds classes, if it does so. */
function classesOf(node) {
  const isAttribute = ts.isJsxAttribute(node);
  const isProperty =
    ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node);
  if (!isAttribute && !isProperty && !ts.isVariableDeclaration(node))
    return undefined;
  const name = nameOf(node);
  if (name === undefined) return undefined;
  const isClassName = name === "className" || name.endsWith("ClassName");
  const isConstant = /^[A-Z0-9_]+$/.test(name) && name.includes("CLASS");
  return ((isAttribute || isProperty) && isClassName) ||
    (!isAttribute && isConstant)
    ? node.initializer
    : undefined;
}

/** The put-together texts that stand in `node`, also inside brackets, a condition, a list or another such text. */
function textsIn(node) {
  if (node === undefined) return [];
  if (ts.isTemplateExpression(node))
    return [
      node,
      ...node.templateSpans.flatMap((span) => textsIn(span.expression)),
    ];
  if (ts.isConditionalExpression(node))
    return [...textsIn(node.whenTrue), ...textsIn(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    switch (node.operatorToken.kind) {
      case ts.SyntaxKind.AmpersandAmpersandToken:
        return textsIn(node.right);
      case ts.SyntaxKind.BarBarToken:
      case ts.SyntaxKind.QuestionQuestionToken:
        return [...textsIn(node.left), ...textsIn(node.right)];
      default:
        return [];
    }
  }
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(textsIn);
  if (ts.isObjectLiteralExpression(node))
    return node.properties.flatMap((property) =>
      textsIn(
        ts.isSpreadAssignment(property)
          ? property.expression
          : property.initializer,
      ),
    );
  if (ts.isCallExpression(node)) {
    const method = node.expression;
    return ts.isPropertyAccessExpression(method) &&
      METHODS.has(method.name.text)
      ? textsIn(method.expression)
      : [];
  }
  if (
    ts.isJsxExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isSpreadElement(node) ||
    ts.isElementAccessExpression(node)
  )
    return textsIn(node.expression);
  return [];
}

/** What touches a value in one put-together text, each with its place in the file. */
function touchesIn(text, source) {
  const touches = [];
  const parts = [text.head, ...text.templateSpans.map((span) => span.literal)];
  for (const [index, part] of parts.entries()) {
    const isFirst = index === 0;
    const isLast = index === parts.length - 1;
    if (part.text === "") {
      if (!isFirst && !isLast)
        touches.push({ word: VALUE, at: part.getStart(source) });
      continue;
    }
    const words = part.text.split(/\s+/);
    if (!isFirst && words[0] !== "")
      touches.push({ word: words[0], at: part.getStart(source) });
    if (!isLast && words.at(-1) !== "")
      touches.push({ word: words.at(-1), at: part.getEnd() });
  }
  return touches;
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
    for (const text of textsIn(classesOf(node)))
      for (const { word, at } of touchesIn(text, source)) {
        const { line } = source.getLineAndCharacterOfPosition(at);
        faults.add(
          `${file}:${line + 1} ${word} touches ${VALUE}: Tailwind does not find it. Put a space between them.`,
        );
      }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...faults];
}

const files = globSync("{apps,packages}/*/src/**/*.{ts,tsx}", { cwd: root })
  .filter((file) => !/\.test\.tsx?$/.test(file))
  .sort();
if (files.length === 0) {
  console.error("There is no file to look for classes in.");
  process.exit(1);
}
const faults = files.flatMap(faultsOf);
if (faults.length > 0) {
  console.error(faults.join("\n"));
  process.exit(1);
}
console.log(`${files.length} files, and no class in them touches a value.`);
