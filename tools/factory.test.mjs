import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { IMAGE } from "./browser.mjs";

const read = (path) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");
const recipe = read(".factory/stack/Dockerfile");
const probe = read(".factory/stack/probe");

test("the builder has the browser, the Node and the pnpm of this repository", () => {
  const node = read(".node-version").trim();
  const [, pnpm] = JSON.parse(read("package.json")).packageManager.split("@");
  assert.equal(recipe.split("\n")[0], `FROM ${IMAGE}`);
  assert.match(recipe, new RegExp(`^ARG NODE_VERSION=${node}$`, "m"));
  assert.match(recipe, new RegExp(`^ARG PNPM_VERSION=${pnpm}$`, "m"));
  assert.match(probe, new RegExp(`^want node .* v${node}$`, "m"));
  assert.match(probe, new RegExp(`^want pnpm .* ${pnpm}$`, "m"));
});

test("the page on the factory is the dashboard with made-up data, at the port the profile names", () => {
  const start = ".factory/preview/start";
  const [, path, port] = read(".factory/repository.yaml").match(
    /^server: \{ start: (\S+), port: (\d+), /m,
  );
  assert.equal(path, start);
  const script = read(start);
  assert.match(script, /^export FRAME_SAMPLE_DATA=1$/m);
  assert.ok(
    script.endsWith(`\nexec node_modules/.bin/next start --port ${port}\n`),
  );
  assert.ok(statSync(join(import.meta.dirname, "..", start)).mode & 0o100);
});

test("the factory's screen lists each page that a link can open", () => {
  const list = join(import.meta.dirname, "../.factory/preview/pages.mjs");
  const { pages } = JSON.parse(execFileSync(process.execPath, [list]));
  const settings = pages.find(
    ({ path }) => path === "/dashboard/settings/general",
  );
  assert.deepEqual(pages[0], { path: "/dashboard", title: "Home" });
  assert.deepEqual(settings, {
    path: "/dashboard/settings/general",
    title: "General",
  });
  assert.deepEqual(
    pages.filter(
      ({ path, title }) => /:|^.dashboard.settings$/.test(path) || !title,
    ),
    [],
  );
  assert.match(
    read(".factory/preview/start"),
    /^node \.factory\/preview\/pages\.mjs > apps\/dashboard\/public\/design-pages\.json\npnpm exec nx run @frame\/dashboard:build /m,
  );
});

test("the builder's workflow ends in the same gate as the profile", () => {
  const gateOf = (name) =>
    JSON.parse(read(`.factory/workflows/${name}.json`)).steps.gate.argv[2];
  const inProfile = read(".factory/repository.yaml")
    .split("    run: |\n")[1]
    .replace(/^ {6}/gm, "");
  assert.equal(gateOf("feature"), inProfile);
  assert.equal(gateOf("env-probe"), inProfile);
});

test("what the builder commits is by the owner of the repository, whoever the park is by", () => {
  const { steps } = JSON.parse(read(".factory/workflows/feature.json"));
  const folder = mkdtempSync(join(tmpdir(), "builder-"));
  const words = join(folder, "private-words.txt");
  const tree = join(folder, "tree");
  const address = ["1+r03t", "users.noreply.github.com"].join("@");
  const by = (name, email) => ({
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: name,
    GIT_AUTHOR_EMAIL: email,
    GIT_COMMITTER_NAME: name,
    GIT_COMMITTER_EMAIL: email,
  });
  const git = (env, ...args) =>
    execFileSync("git", args, { cwd: tree, env, encoding: "utf8" }).trim();
  // A step gets what the workflow names for it, and no author from anywhere else.
  const step = (name, ...args) => {
    const env = { ...by("", ""), ...steps[name].env };
    delete env.GIT_AUTHOR_NAME;
    delete env.GIT_AUTHOR_EMAIL;
    const script = steps[name].argv[2].replaceAll(
      "/usr/lib/frame-reference/private-words.txt",
      words,
    );
    execFileSync("sh", ["-c", script, name, ...args], { cwd: tree, env });
  };
  const made = () => git(process.env, "log", "-1", "--format=%an <%ae>, %cn");
  try {
    mkdirSync(join(tree, "tools"), { recursive: true });
    writeFileSync(words, "a word of ours\n");
    copyFileSync(
      join(import.meta.dirname, "check-public.mjs"),
      join(tree, "tools/check-public.mjs"),
    );
    // GitHub writes the name a person shows, which changes; the address stays.
    const owner = by("A Shown Name", address);
    const bot = by("another", "another@shop.example");
    git(owner, "init", "--quiet");
    git(owner, "add", "--all");
    git(owner, "commit", "--quiet", "--message=feat: a");
    git(bot, "commit", "--quiet", "--allow-empty", "--message=feat: b");
    git(owner, "update-ref", "refs/remotes/origin/main", "HEAD");
    writeFileSync(join(tree, "one.txt"), "one\n");
    git(bot, "add", "one.txt");
    const commitTree = (tree, parent, subject) =>
      git(bot, "commit-tree", tree, "-p", parent, "-m", subject);
    const park = commitTree(git(bot, "write-tree"), "HEAD", "feat: c");
    git(bot, "reset", "--quiet");
    step("commit", park, "1");
    assert.equal(made(), `r03t <${address}>, factory-forgecart[bot]`);
    const main = "origin/main";
    step("absorb-main", commitTree(`${main}^{tree}`, main, "feat: d"), "1");
    assert.equal(git(bot, "log", "-1", "--format=%p").split(" ").length, 2);
    assert.equal(made(), `r03t <${address}>, factory-forgecart[bot]`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
