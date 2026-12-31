// A shopper loads nothing of the dashboard, so no file of the storefront may import one of it.
// This check asks TypeScript for every file the storefront is made of and refuses those of the dashboard.
//
//   node tools/check-storefront.mjs [folder of the repository]

import { execFileSync } from "node:child_process";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, ".."));

/** The files of `files` that lie in one of the apps, by their path from the top folder. */
function filesOf(app, files) {
  const folder = join(root, "apps", app);
  return files
    .filter((file) => {
      const path = relative(folder, file);
      return !path.startsWith("..") && !isAbsolute(path);
    })
    .map((file) => relative(root, file));
}

const files = execFileSync(
  process.execPath,
  [
    fileURLToPath(import.meta.resolve("typescript/lib/tsc.js")),
    "--listFilesOnly",
    "--project",
    join(root, "apps/storefront"),
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
  .split("\n")
  .filter(Boolean);

const own = filesOf("storefront", files);
if (own.length === 0) {
  console.error("TypeScript names no file of the storefront.");
  process.exit(1);
}
const faults = filesOf("dashboard", files);
if (faults.length > 0) {
  console.error(
    `The storefront holds files of the dashboard:\n${faults.join("\n")}`,
  );
  process.exit(1);
}
console.log(`${own.length} files of the storefront, none of the dashboard.`);
