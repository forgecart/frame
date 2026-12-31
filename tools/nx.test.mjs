import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const repository = join(import.meta.dirname, "..");

/** A small repository with the settings of this one and one app, whose build copies a file. */
function repositoryWithOneApp(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "frame-nx-")));
  t.after(() => rmSync(root, { recursive: true }));
  for (const file of [".gitignore", "nx.json", "pnpm-workspace.yaml"]) {
    copyFileSync(join(repository, file), join(root, file));
  }
  mkdirSync(join(root, "node_modules"));
  symlinkSync(
    join(repository, "node_modules/nx"),
    join(root, "node_modules/nx"),
  );
  const app = {
    write(path, text) {
      const file = join(root, "apps/shop", path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    },
    read: (path) => readFileSync(join(root, "apps/shop", path), "utf8"),
    has: (path) => existsSync(join(root, "apps/shop", path)),
    /** Whether Nx has built, and not put back what it had kept. */
    build: () =>
      !/local cache|1 cached/.test(
        execFileSync(
          process.execPath,
          [join(root, "node_modules/nx/dist/bin/nx.js"), "run", "shop:build"],
          { cwd: root, encoding: "utf8" },
        ),
      ),
  };
  // Nx runs a script with the pnpm of this repository, or else with the newest one from the network.
  const { packageManager } = JSON.parse(
    readFileSync(join(repository, "package.json"), "utf8"),
  );
  app.write(
    "../../package.json",
    JSON.stringify({ name: "small", packageManager }),
  );
  app.write("../../pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  app.write("../../node_modules/.modules.yaml", "{}\n");
  app.write(
    "package.json",
    '{ "name": "shop", "scripts": { "build": "node build.mjs" } }',
  );
  app.write(
    "build.mjs",
    `import { cpSync, rmSync } from "node:fs";
     rmSync(".next/server", { recursive: true, force: true });
     cpSync("page.txt", ".next/server/page.txt");`,
  );
  app.write("page.txt", "first");
  return app;
}

// A server of Next.js keeps the pages it has drawn below `.next/server`. If one stays there when Nx puts back
// a build it has kept, the server answers with the page of another build.
test("a build that Nx has kept takes the place of a newer one, and the files of the dev server stay", (t) => {
  const app = repositoryWithOneApp(t);
  assert.equal(app.build(), true);
  app.write("page.txt", "second");
  assert.equal(app.build(), true);
  app.write(".next/server/route-cache/page.txt", "second, as it was drawn");
  app.write(".next/dev/page.txt", "of the dev server");

  app.write("page.txt", "first");
  assert.equal(app.build(), false);
  assert.equal(app.read(".next/server/page.txt"), "first");
  assert.equal(app.has(".next/server/route-cache"), false);
  assert.equal(app.read(".next/dev/page.txt"), "of the dev server");
});

test("another version of a package builds everything anew", (t) => {
  const app = repositoryWithOneApp(t);
  assert.equal(app.build(), true);
  assert.equal(app.build(), false);
  app.write("../../pnpm-lock.yaml", "lockfileVersion: '9.0'\n# another\n");
  assert.equal(app.build(), true);
});
