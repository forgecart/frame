// The top `package.json` of a release, and the packages that its files name.
//
// - It is the one of this repository, less what only this repository needs, so that `pnpm install --frozen-lockfile`
//   finds the packages of the lockfile in it.
// - Every package has an exact number. Only `peerDependencies` may name a range.

import type { Form } from "./form.ts";

const SDK = "@forgecart/sdk";

/** The fields of a `package.json` in which a package has an exact number. */
const EXACT = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
] as const;

type PackageFile = Partial<
  Record<(typeof EXACT)[number] | "peerDependencies", Record<string, unknown>>
>;

/** Three figures, and after them perhaps a word for a version before the final one: 1.2.3 or 1.2.3-rc.1. */
const NUMBER =
  /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/;

const isNumber = (value: unknown): value is string =>
  typeof value === "string" && NUMBER.test(value);

/** The text of the top `package.json` in a release. */
export function packageOf(text: string, number: string, form: Form): string {
  const { private: _, ...value } = JSON.parse(text);
  const scripts: Record<string, string> = value.scripts ?? {};
  for (const name of form.scripts)
    if (!Object.hasOwn(scripts, name))
      throw new Error(
        `scripts: package.json has no ${JSON.stringify(name)}, which the form names`,
      );
  const release = {
    ...value,
    name: "@forgecart/frame",
    version: number,
    repository: {
      type: "git",
      url: "git+https://github.com/forgecart/frame.git",
    },
    scripts: Object.fromEntries(
      Object.entries(scripts).filter(([name]) => form.scripts.includes(name)),
    ),
  };
  return `${JSON.stringify(release, null, 2)}\n`;
}

/** The number of the SDK that the files name, or an empty text where none names it. */
export function sdkOf(files: ReadonlyMap<string, string>): string {
  const named: { path: string; value: unknown }[] = [];
  for (const [path, text] of files) {
    const file: PackageFile = JSON.parse(text);
    for (const field of EXACT)
      if (Object.hasOwn(file[field] ?? {}, SDK))
        named.push({ path, value: file[field]?.[SDK] });
    // A range may stand here, and then it says nothing about the one number.
    const peer = file.peerDependencies?.[SDK];
    if (isNumber(peer)) named.push({ path, value: peer });
  }
  const list = (entries: typeof named) =>
    entries
      .map(({ path, value }) => `${path}: ${JSON.stringify(value)}`)
      .join(", ");
  const ranges = named.filter(({ value }) => !isNumber(value));
  if (ranges.length > 0)
    throw new Error(`${SDK} has no exact number: ${list(ranges)}`);
  const numbers = new Set(named.map(({ value }) => String(value)));
  if (numbers.size > 1)
    throw new Error(`${SDK} has more than one number: ${list(named)}`);
  const [number = ""] = numbers;
  return number;
}

/** What is wrong with the packages that one package.json names, one text for each. */
export function dependencyFaults(path: string, text: string): string[] {
  const file: PackageFile = JSON.parse(text);
  return EXACT.flatMap((field) =>
    Object.entries(file[field] ?? {})
      .filter(
        ([, value]) =>
          !isNumber(value) && !String(value).startsWith("workspace:"),
      )
      .map(
        ([name, value]) =>
          `${path}: ${field}: ${name} has no exact number: ${JSON.stringify(value)}`,
      ),
  );
}
