import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { readForm } from "./form.ts";

const ROOT = join(import.meta.dirname, "../..");

/** How many bytes of each text an agent is given at its start. */
const MOST_BYTES = 16_384;

const { kept } = readForm(
  readFileSync(join(ROOT, "release/form.json"), "utf8"),
);

test("FRLS-0010 each place of the merchant stands in the repository, and the two free names have no folder", () => {
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "-c", "-o", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 ** 3 },
  )
    .split("\0")
    // Git still names a file that was deleted and not committed.
    .filter((path) => path !== "" && existsSync(join(ROOT, path)));
  const isThere = (place: string) =>
    files.some((path) =>
      place.endsWith("/") ? path.startsWith(place) : path === place,
    );
  assert.notEqual(kept.length, 0);
  assert.deepEqual(
    kept.filter((place) => !isThere(place)),
    [],
  );

  const lines = readFileSync(join(ROOT, "pnpm-workspace.yaml"), "utf8")
    .split("\n")
    .map((line) => line.trim());
  for (const name of ["functions", "hooks"]) {
    assert.ok(lines.includes(`- ${name}/*`), name);
    assert.equal(isThere(`${name}/`), false, name);
  }
});

test("FRLS-0011 AGENTS.md names each place of the merchant, and neither text is longer than an agent is given", () => {
  const agents = readFileSync(join(ROOT, "AGENTS.md"), "utf8");
  for (const words of [...kept, "functions", "hooks"])
    assert.ok(agents.includes(words), words);
  for (const path of ["AGENTS.md", "SHOP.md"]) {
    const { length } = readFileSync(join(ROOT, path));
    assert.ok(length <= MOST_BYTES, `${path} has ${length} bytes`);
  }
});
