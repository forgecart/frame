import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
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
import { test, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import { pathToFileURL } from "node:url";

import { COMMANDS, nodeRun, playwrightRuns, readCheck } from "./read-check.mjs";

const program = join(import.meta.dirname, "read-check.mjs");
const packages = join(import.meta.dirname, "../node_modules");

const PAGE = "packages/rule/src/[[...page]]";

/** The files of the small repository. Its one rule is how many a person may take. */
const FILES = {
  // Without a slash, since the packages are a link here.
  ".gitignore": "node_modules\ntest-results\n",
  "package.json": '{ "type": "module" }\n',
  "playwright.config.ts": `import { defineConfig } from "@playwright/test";
export default defineConfig({ testDir: "packages/rule/browser" });
`,
  "packages/rule/package.json": '{ "type": "module" }\n',
  "packages/rule/src/rule.ts": "export const most = 3;\n",
  [`${PAGE}/page.ts`]: "export const page = 1;\n",
  "packages/rule/browser/words.ts": 'export const word = "three";\n',
};

/** What a command does, as a program of its own: it also notes in the file `log` that it was asked for. */
const command = (log: string, name: string, work = "") => [
  process.execPath,
  "-e",
  `const fs = require("node:fs"); fs.appendFileSync(${JSON.stringify(log)}, "${name}\\n"); ${work}`,
];

/** A repository with two commits, `origin/main` on the first, and the commands to try its tests with. */
function makeRepository(t: TestContext) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "frame-read-check-")));
  t.after(() => rmSync(root, { recursive: true }));
  const top = join(root, "repository");
  const log = join(root, "log");
  const git = (...words: string[]) =>
    execFileSync("git", words, {
      cwd: top,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "A person",
        GIT_AUTHOR_EMAIL: "person@frame.example",
        GIT_COMMITTER_NAME: "A person",
        GIT_COMMITTER_EMAIL: "person@frame.example",
      },
    });
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(top, path)), { recursive: true });
    writeFileSync(join(top, path), text);
  };

  for (const [path, text] of Object.entries(FILES)) write(path, text);
  symlinkSync(packages, join(top, "node_modules"));
  git("init", "--quiet");
  git("add", ".");
  git("commit", "--quiet", "--message=the rule");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  write("packages/rule/src/rule.ts", "export const most = 4;\n");
  git("commit", "--quiet", "--all", "--message=another rule");

  const link = `fs.symlinkSync(${JSON.stringify(packages)}, "node_modules");`;
  const look = `fs.appendFileSync(${JSON.stringify(log)}, fs.globSync("**/zz-read-*", { exclude: ["node_modules"] }).join());`;
  const setup = {
    top,
    install: command(log, "install", link),
    build: command(log, "build", look),
    browser: [
      process.execPath,
      join(packages, "@playwright/test/cli.js"),
      "test",
    ],
  };
  return {
    root,
    top,
    setup,
    git,
    write,
    /** Which commands were asked for, one on each line, and behind `build` the tests that lay there at that moment. */
    asked: () => (existsSync(log) ? readFileSync(log, "utf8") : ""),
    run: (list: unknown, commands = setup) =>
      readCheck(["--findings", JSON.stringify(list)], commands),
  };
}

const unit = (body: string, before = "") =>
  `import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { test } from "node:test";
${before}
test("zz read the rule", async () => { ${body} });
`;

function findingOf(source: string, fields: Record<string, unknown> = {}) {
  return {
    kind: "unit",
    folder: "packages/rule/src",
    test: "zz read the rule",
    source,
    loses: "A person takes one too many.",
    promise: "README.md:3 A person may take three.",
    since: "change",
    ...fields,
  };
}

const RED = unit("assert.equal(1, 2);");

test("a test that is red three times sends the change back", async (t) => {
  const { run, asked } = makeRepository(t);
  const { status, output, error } = await run([findingOf(RED)]);
  assert.equal(status, 1, error);
  assert.equal(error, "");
  const [first, second, third, ...rest] = output.split("\n");
  assert.equal(first, "read-check: 1 of 1 red");
  assert.equal(
    second,
    "red: zz read the rule (packages/rule/src): A person takes one too many.",
  );
  assert.equal(third, "promised: README.md:3 A person may take three.");
  assert.match(rest.join("\n"), /1 !== 2/);
  assert.ok(rest.length <= 40);
  // Nothing was built for a test of Node's.
  assert.equal(asked(), "");

  // The folder of a page can have a name that Node would take for a pattern.
  const beside = `import { page } from "./page.ts";`;
  const { output: ofPage } = await run([
    findingOf(unit("assert.equal(page, 2);", beside), { folder: PAGE }),
    findingOf(unit("assert.equal(page, 1);", beside), { folder: PAGE }),
  ]);
  assert.match(ofPage, /^read-check: 1 of 2 red\nred: zz read the rule /);
  assert.match(ofPage, /\nnot red: zz read the rule: passed in 3 of 3 runs$/);
});

test("a test that is red only sometimes holds nothing up", async (t) => {
  const { root, run } = makeRepository(t);
  const seen = JSON.stringify(join(root, "seen"));
  const { status, output } = await run([
    findingOf(
      unit(
        `const again = existsSync(${seen}); writeFileSync(${seen}, ""); assert.ok(again);`,
      ),
    ),
    findingOf(unit("assert.equal(1, 1);")),
  ]);
  assert.equal(status, 0);
  assert.deepEqual(output.split("\n"), [
    "read-check: 0 of 2 red",
    "not red: zz read the rule: passed in 2 of 3 runs",
    "not red: zz read the rule: passed in 3 of 3 runs",
  ]);
});

test("a test that cannot run is no fault of the change", async (t) => {
  const { run } = makeRepository(t);
  const { status, output } = await run([
    findingOf(unit("assert.equal(1, 2);", 'import "./gone.ts";')),
    findingOf(unit('throw new TypeError("no such thing");')),
    findingOf(RED, { test: "zz read another rule" }),
  ]);
  assert.equal(status, 0);
  const [first, ...lines] = output.split("\n");
  assert.equal(first, "read-check: 0 of 3 red");
  assert.equal(lines.length, 3);
  assert.match(
    lines[0] ?? "",
    /^not red: zz read the rule: it did not run: .*Cannot find module .*gone\.ts/,
  );
  assert.equal(
    lines[1],
    "not red: zz read the rule: it did not run: no such thing",
  );
  assert.equal(
    lines[2],
    "not red: zz read another rule: it did not run: no test has this title",
  );
});

/** A report of Node's, as `--test-reporter=tap` writes it. */
const NODE_REPORT = String.raw`TAP version 13
# ok 1 - zz read only said
# Subtest: zz read asks
not ok 1 - zz read asks
  ---
  duration_ms: 1.2
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    
    1 !== 2
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  ...
# Subtest: zz read hangs
not ok 2 - zz read hangs
  ---
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 30000ms'
  code: 'ERR_TEST_FAILURE'
  ...
# Subtest: zz read number \#1 of a\\b\\tc
not ok 3 - zz read number \#1 of a\\b\\tc
  ---
  failureType: 'testCodeFailure'
  error: 'Missing expected rejection.'
  code: 'ERR_ASSERTION'
  ...
# Subtest: zz read passes
ok 4 - zz read passes
  ---
  duration_ms: 0.1
  ...
# Subtest: zz read waits
ok 5 - zz read waits # SKIP not now
  ---
  duration_ms: 0.1
  ...
# Subtest: zz read throws
not ok 6 - zz read throws
  ---
  failureType: 'testCodeFailure'
  error: |-
    ok 7 - zz read only in a message
    code: 'ERR_ASSERTION'
  code: 'ERR_TEST_FAILURE'
  name: 'TypeError'
  actual:
    code: 'ERR_ASSERTION'
  ...
1..6
`;

const COLOURED =
  "Error: \u001b[2mexpect(\u001b[22m\u001b[31mreceived\u001b[39m\u001b[2m).\u001b[22mtoBe\u001b[2m(\u001b[22m2\u001b[2m)\u001b[22m\n\nExpected: 2";

/** A report of Playwright's, as `--reporter=json` writes it, with a result for each status and message. */
function playwrightReport(
  results: Record<string, { status: string; message?: string }[]>,
) {
  const specs = Object.entries(results).flatMap(([title, ran]) =>
    ran.map(({ status, message }) => ({
      title,
      tests: [
        {
          results: [
            {
              status,
              errors: message === undefined ? [] : [{ message }],
              stdout: [{ text: "said\n" }],
              stderr: [],
            },
          ],
        },
      ],
    })),
  );
  return JSON.stringify({
    suites: [{ specs: [], suites: [{ specs }] }],
    errors: [],
  });
}

test("a report is read by what the test asked", () => {
  const ofNode = (title: string) => {
    const { shown, why } = nodeRun(NODE_REPORT, title);
    return why === "" ? shown : `${shown}: ${why}`;
  };
  assert.equal(ofNode("zz read asks"), "red");
  assert.equal(ofNode("zz read hangs"), "red");
  assert.equal(ofNode("zz read number #1 of a\\b\tc"), "red");
  assert.equal(ofNode("zz read passes"), "passed");
  assert.equal(ofNode("zz read waits"), "nothing: it was skipped");
  assert.equal(
    ofNode("zz read throws"),
    "nothing: ok 7 - zz read only in a message",
  );
  for (const title of [
    "zz read",
    "zz read only said",
    "zz read only in a message",
  ])
    assert.equal(ofNode(title), "nothing: no test has this title");

  const report = playwrightReport({
    "zz read asks": [
      { status: "failed", message: COLOURED },
      { status: "passed" },
    ],
    "zz read asks in words": [
      {
        status: "failed",
        message: "Error: the sum\n\n\u001b[2mexpect(\u001b[22mreceived)",
      },
    ],
    "zz read hangs": [
      { status: "timedOut", message: "Test timeout of 30000ms exceeded." },
    ],
    "zz read waits": [{ status: "skipped" }],
    "zz read throws": [
      {
        status: "failed",
        message: "TypeError: no\n\n> 3 | expect(no.x).toBe(2);",
      },
    ],
  });
  const ofPlaywright = (title: string) =>
    playwrightRuns(report, title).map(({ shown, why }) =>
      why === "" ? shown : `${shown}: ${why}`,
    );
  assert.deepEqual(ofPlaywright("zz read asks"), ["red", "passed"]);
  assert.deepEqual(ofPlaywright("zz read asks in words"), ["red"]);
  assert.deepEqual(ofPlaywright("zz read hangs"), ["red"]);
  assert.deepEqual(ofPlaywright("zz read waits"), ["nothing: it was skipped"]);
  assert.deepEqual(ofPlaywright("zz read throws"), ["nothing: TypeError: no"]);
  assert.deepEqual(ofPlaywright("zz read"), [
    "nothing: no test has this title",
  ]);
  // The lines that are shown have what the test said and what it asked, without the colours.
  assert.match(
    playwrightRuns(report, "zz read asks")[0]?.wrote ?? "",
    /^said\nError: expect\(received\)\.toBe\(2\)\n/,
  );
  assert.deepEqual(
    playwrightRuns(
      '{"suites":[],"errors":[{"message":"Error: Cannot find module\\n  at x"}]}',
      "zz read asks",
    ).map(({ why }) => why),
    ["Error: Cannot find module"],
  );
});

const browserTest = (body: string) =>
  `import { expect, test } from "@playwright/test";
test("zz read the rule", async ({}) => { ${body} });
`;
const IN_BROWSER = { kind: "browser", folder: "packages/rule/browser" };

test("a test of the browser is built for first and run three times", async (t) => {
  const { root, run, asked } = makeRepository(t);
  const ran = JSON.stringify(join(root, "ran"));
  const source = browserTest(
    `process.getBuiltinModule("node:fs").appendFileSync(${ran}, "x"); expect(1).toBe(2);`,
  );
  const { status, output, error } = await run([
    findingOf(source, IN_BROWSER),
    findingOf(browserTest("expect(1).toBe(1);"), IN_BROWSER),
  ]);
  assert.equal(status, 1, error);
  assert.match(output, /^read-check: 1 of 2 red\nred: zz read the rule /);
  assert.match(output, /\nError: expect\(received\)\.toBe\(expected\)/);
  assert.match(output, /\nnot red: zz read the rule: passed in 3 of 3 runs$/);
  assert.equal(readFileSync(join(root, "ran"), "utf8"), "xxx");
  assert.equal(asked(), "build\n");

  // The program builds as `pnpm run browser` does.
  const { scripts } = JSON.parse(
    readFileSync(join(import.meta.dirname, "../package.json"), "utf8"),
  );
  assert.equal(
    `pnpm exec ${scripts.browser.replaceAll('"', "")}`,
    `${COMMANDS.build.join(" ")} && node ${COMMANDS.browser.slice(1).join(" ")}`,
  );
});

test("a list that is too long or not in its form is refused", async (t) => {
  const { root, setup, run } = makeRepository(t);
  const ran = join(root, "ran");
  const good = findingOf(unit(`writeFileSync(${JSON.stringify(ran)}, "");`));
  const { loses: _, ...withoutLoses } = good;
  const assertRefused = (
    { status, output, error }: Awaited<ReturnType<typeof run>>,
    why: RegExp,
  ) => {
    assert.equal(status, 2, error);
    assert.equal(output, "");
    assert.match(error, /^[^\n]+$/);
    assert.match(error, why);
  };

  assertRefused(await run([good, good, good, good]), /4 entries/);
  for (const [entry, why] of [
    [{ ...good, folder: "../elsewhere" }, /not allowed/],
    [{ ...good, folder: "packages/rule" }, /not allowed/],
    [{ ...good, folder: "packages/rule/browser" }, /not allowed/],
    [{ ...good, folder: "tools/hooks" }, /not allowed/],
    [{ ...good, ...IN_BROWSER, folder: "packages/rule/src" }, /not allowed/],
    [{ ...good, folder: "packages/rule/src/.." }, /not there/],
    [{ ...good, folder: "packages/rule/src/gone" }, /not there/],
    [{ ...good, test: "the rule" }, /begin/],
    [{ ...good, test: "zz read the\nrule" }, /line break/],
    [withoutLoses, /fields/],
    [{ ...good, remark: "A word more" }, /fields/],
    [{ ...good, loses: 3 }, /no text/],
    [{ ...good, kind: "other" }, /kind/],
    [{ ...good, since: "never" }, /since/],
    [null, /no object/],
  ] as const)
    assertRefused(await run([good, entry]), why);
  assertRefused(await run(good), /no list/);
  assertRefused(await readCheck(["--findings", "{"], setup), /no JSON/);
  assertRefused(await readCheck([], setup), /called like this/);
  assertRefused(
    await readCheck(["--file", join(root, "gone.json")], setup),
    /cannot be read/,
  );
  assert.ok(!existsSync(ran));

  // The same entry runs once the list is good, here from a file.
  const list = join(root, "list.json");
  writeFileSync(list, JSON.stringify([good]));
  assert.equal((await readCheck(["--file", list], setup)).status, 0);
  assert.ok(existsSync(ran));
});

test("a fault that main had before holds nothing up", async (t) => {
  const { run, asked, git } = makeRepository(t);
  const rule = 'import { most } from "./rule.ts";';
  const both = findingOf(unit("assert.equal(most, 5);", rule), {
    since: "before",
  });
  const second = findingOf(unit("assert.equal(most, 3);", rule), {
    since: "before",
  });
  const passing = findingOf(unit("assert.equal(most, 4);", rule), {
    since: "before",
  });

  const old = await run([both]);
  assert.equal(old.status, 0, old.error);
  assert.deepEqual(old.output.split("\n"), [
    "read-check: 0 of 1 red",
    "not red: zz read the rule: main had it before: A person takes one too many.",
  ]);
  assert.equal(asked(), "install\n");

  const fresh = await run([second]);
  assert.equal(fresh.status, 1, fresh.error);
  assert.match(fresh.output, /^read-check: 1 of 1 red\nred: /);

  // One that is not red here is not tried there.
  assert.equal((await run([passing])).status, 0);
  assert.equal(asked(), "install\ninstall\n");

  const inBrowser = await run([
    findingOf(browserTest("expect(1).toBe(2);"), {
      ...IN_BROWSER,
      since: "before",
    }),
  ]);
  assert.match(inBrowser.output, /main had it before/);
  assert.equal(asked(), "install\ninstall\nbuild\ninstall\nbuild\n");

  git("update-ref", "-d", "refs/remotes/origin/main");
  const without = await run([both]);
  assert.equal(without.status, 3);
  assert.equal(without.output, "");
  assert.match(without.error, /^origin\/main is not there[^\n]*\.$/);
});

test("no test and no folder is left behind", async (t) => {
  const { root, setup, run, git, write } = makeRepository(t);
  const assertClean = () => {
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("worktree", "list").trimEnd().split("\n").length, 1);
  };
  const inBrowser = findingOf(
    // The first time Playwright writes down what it will expect from then on.
    browserTest('expect("three").toMatchSnapshot("word.txt");'),
    IN_BROWSER,
  );

  assert.equal((await run([findingOf(RED)])).status, 1);
  assertClean();
  assert.equal((await run([findingOf(RED), {}])).status, 2);
  assertClean();
  assert.equal((await run([inBrowser])).status, 0);
  assertClean();

  const broken = [
    process.execPath,
    "-e",
    "console.error('it broke'); process.exit(1)",
  ];
  const failed = await run([inBrowser], { ...setup, build: broken });
  assert.deepEqual(failed, {
    status: 3,
    output: "",
    error: "The apps cannot be built: it broke",
  });
  assertClean();
  const notInstalled = await run([findingOf(RED, { since: "before" })], {
    ...setup,
    install: broken,
  });
  assert.equal(notInstalled.status, 3);
  assertClean();
  const noBrowser = await run([inBrowser], { ...setup, browser: broken });
  assert.equal(noBrowser.status, 3);
  assertClean();

  // A run that was killed could not take its test away.
  write("packages/rule/src/zz-read-9.test.ts", RED);
  write("packages/rule/browser/zz-read-9.spec.ts", RED);
  assert.equal((await run([findingOf(unit(""))])).status, 0);
  assertClean();

  // One that is stopped still can.
  const waits = join(root, "waits");
  const list = JSON.stringify([
    findingOf(
      unit(
        `writeFileSync(${JSON.stringify(waits)}, ""); await new Promise((done) => setTimeout(done, 20_000));`,
      ),
    ),
  ]);
  const stopped = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { readCheck } from ${JSON.stringify(pathToFileURL(program).href)};
       const { status } = await readCheck(["--findings", ${JSON.stringify(list)}], ${JSON.stringify(setup)});
       process.exitCode = status;`,
    ],
    { stdio: "ignore" },
  );
  const ended = new Promise((done) => {
    stopped.once("exit", done);
  });
  while (!existsSync(waits) && stopped.exitCode === null) await setTimeout(50);
  stopped.kill("SIGTERM");
  assert.equal(await ended, 3);
  assertClean();
});
