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

const tool = join(import.meta.dirname, "check-classes.mjs");

/** Runs the check on a small repository that holds these files, each given by its lines. */
function check(t, files) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "frame-classes-")));
  t.after(() => rmSync(root, { recursive: true }));
  for (const [path, lines] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), lines.join("\n"));
  }
  return spawnSync(process.execPath, [tool, root], { encoding: "utf8" });
}

/** The line that names a fault. */
const fault = (place, word) =>
  `${place} ${word} touches \${…}: Tailwind does not find it. Put a space between them.\n`;

test("DFND-0224 a class that touches a value is refused with its file and its line", (t) => {
  const run = check(t, {
    "apps/dashboard/src/bar/bar.tsx": [
      "export const Bar = ({ shown, look, icon }) => (",
      "  <div",
      '    className={`grid lg:px-0${shown ? " open" : ""}`.trim()}',
      "  >",
      "    <i className={`${look}size-4 iconify`} />",
      "    <i className={shown && (look ? `iconify lucide--${icon}` : undefined)} />",
      "    <Part rowClassName={[`gap-2 ${look}`, `${look}${icon}`].join(' ')} />",
      "    <i className={`gap-2 ${shown ? `p-${look}` : ''}`} />",
      "  </div>",
      ");",
    ],
    "packages/ui/src/tile.ts": [
      "export const tile = (active) => ({",
      '  className: `menu-tile${active ? " active" : ""}`,',
      "});",
      "const VARIANT_CLASSES: Record<string, string> = {",
      "  card: `card",
      "    shadow${ink} flex`,",
      "};",
    ],
  });
  assert.equal(
    run.stderr,
    fault("apps/dashboard/src/bar/bar.tsx:3", "lg:px-0") +
      fault("apps/dashboard/src/bar/bar.tsx:5", "size-4") +
      fault("apps/dashboard/src/bar/bar.tsx:6", "lucide--") +
      fault("apps/dashboard/src/bar/bar.tsx:7", "${…}") +
      fault("apps/dashboard/src/bar/bar.tsx:8", "p-") +
      fault("packages/ui/src/tile.ts:2", "menu-tile") +
      fault("packages/ui/src/tile.ts:6", "shadow"),
  );
  assert.equal(run.status, 1);
});

test("DFND-0225 a class that stands free, and a text that is no class, pass", (t) => {
  const run = check(t, {
    "apps/dashboard/src/bar.tsx": [
      "const ADDRESS = `/parts/${part}`;",
      "const ROW_CLASSES = { wide: `flex ${gap} p-2` };",
      "export const Bar = ({ look, shown, name }) => (",
      "  <div",
      "    className={`grid ${look} gap-2",
      "      ${shown ? 'open' : ''}",
      "    `}",
      "    data-testid={`bar-${name}`}",
      "    style={{ height: `${name}px` }}",
      "  >",
      "    <i className={`${look}`} />",
      "    <i className={`${look} ${name}`.trim()} />",
      "    <i className={classOf(`bar-${name}`)} />",
      "    <i className={name === `bar-${look}` ? 'open' : LOOKS[`bar-${look}`]} />",
      "  </div>",
      ");",
    ],
    "apps/dashboard/src/bar.test.tsx": [
      "export const bar = <i className={`lucide--${icon}`} />;",
    ],
    "apps/dashboard/browser/bar.ts": [
      "export const bar = { className: `lucide--${icon}` };",
    ],
  });
  assert.equal(run.stderr, "");
  assert.equal(run.stdout, "1 files, and no class in them touches a value.\n");
  assert.equal(run.status, 0);
});

test("DFND-0226 no class of this repository touches a value, and the checks look for it", () => {
  const run = spawnSync(process.execPath, [tool], { encoding: "utf8" });
  assert.equal(run.stderr, "");
  assert.equal(run.status, 0);

  const { scripts } = JSON.parse(
    readFileSync(join(import.meta.dirname, "../package.json"), "utf8"),
  );
  assert.equal(scripts["check:classes"], "node tools/check-classes.mjs");
  const steps = scripts.check.split(" && ");
  assert.equal(
    steps[steps.indexOf("pnpm run check:storefront") + 1],
    "pnpm run check:classes",
  );
});

test("is not green when it has read no file", (t) => {
  const run = check(t, { "apps/dashboard/page.tsx": ["export {};"] });
  assert.equal(run.stderr, "There is no file to look for classes in.\n");
  assert.equal(run.status, 1);
});
