// Runs tests that claim a fault in a change, each three times, and says which are red every time.
// So a change is sent back for a fault that was shown, and never for a remark.
//
//   node tools/read-check.mjs --findings '<list>'
//   node tools/read-check.mjs --file <path>
//
// The list is JSON, with three entries at most. Each has exactly these fields, and each is a text:
//
//   kind     `unit` for a test of Node's, `browser` for one of Playwright's
//   folder   where the file has to stand, from the top folder: `packages/data/src/chat`, `apps/dashboard/browser`
//   test     the whole title; it begins with `zz read `, as no test of this repository does
//   source   the whole file, with this one test
//   loses    what a person loses by the fault, in one sentence
//   promise  the line that promises what the test asks for: `path:line` and its words
//   since    `change` when this change brought the fault, `before` when it was in `main` already
//
// A test is red when it fails by what it asks. One that cannot run, or breaks by an error of its own, shows nothing.
//
// It ends with one of four statuses:
//
//   0  no test is red by this change
//   1  a test is red by this change: three times out of three, and not on `main` too where it says `before`
//   2  the list is refused, and no test has run. One sentence on standard error says why
//   3  nothing can be said about the change: the apps cannot be built, no browser can be started, `origin/main` is not
//      there, or something else went wrong around the tests. One sentence on standard error says what

import { spawn, spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, stripVTControlCharacters } from "node:util";

/**
 * @typedef {object} Finding
 * @property {"unit" | "browser"} kind
 * @property {string} folder
 * @property {string} test
 * @property {string} source
 * @property {string} loses
 * @property {string} promise
 * @property {"change" | "before"} since
 *
 * @typedef {object} Setup
 * @property {string} top the top folder of the repository
 * @property {string[]} install the command that fetches the packages, with its arguments
 * @property {string[]} build the command that builds both apps
 * @property {string[]} browser the command that starts the tests of the browser
 *
 * @typedef {object} Run what one run of a test shows
 * @property {"red" | "passed" | "nothing"} shown
 * @property {string} why the line that says why it shows nothing; empty in every other case
 * @property {string} wrote what the test wrote
 */

/** The commands for this repository. They are started in the top folder, be it this one or the one with the files of `main`. */
export const COMMANDS = {
  install: ["pnpm", "install", "--frozen-lockfile", "--prefer-offline"],
  // As in the script `browser` of package.json.
  build: [
    "pnpm",
    "exec",
    "nx",
    "run-many",
    "--targets=build",
    "--projects=apps/*",
  ],
  browser: [process.execPath, "tools/browser.mjs"],
};

const MOST = 3;
const RUNS = 3;
const LINES = 40;
/** After this many seconds a run of Node's is cut: a test that never gives way is not stopped by Node itself. */
const SECONDS = 45;

const FIELDS = [
  "folder",
  "kind",
  "loses",
  "promise",
  "since",
  "source",
  "test",
];

const FOLDERS = {
  unit: /^(tools|(apps|packages)\/[^/]+\/src(\/[^/]+)*)$/,
  browser: /^(apps|packages)\/[^/]+\/browser$/,
};

/** A file of this program, or the folder in which Playwright keeps what such a file expects to see. */
const OWN_FILE = /(^|\/)zz-read-\d+\.(test|spec)\.ts(-snapshots)?$/;

/** Why there is no verdict, as one sentence, and the status that says so. */
class Stop extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** A text on one line, without the signs that steer a terminal. */
function lineOf(text) {
  return stripVTControlCharacters(text)
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();
}

/** The last lines of a text, without the empty ones at its end. */
function endOf(text, count) {
  return stripVTControlCharacters(text)
    .trimEnd()
    .split(/\r?\n/)
    .slice(-count)
    .join("\n");
}

/** The list that the call gives, as a text. */
function readCall(words) {
  const refusal = new Stop(
    2,
    "It is called like this: node tools/read-check.mjs --findings '<list>' | --file <path>",
  );
  let values;
  try {
    ({ values } = parseArgs({
      args: words,
      options: { findings: { type: "string" }, file: { type: "string" } },
    }));
  } catch {
    throw refusal;
  }
  if ((values.findings === undefined) === (values.file === undefined))
    throw refusal;
  if (values.findings !== undefined) return values.findings;
  try {
    return readFileSync(values.file, "utf8");
  } catch (error) {
    throw new Stop(
      2,
      `The file ${values.file} cannot be read (${error.code ?? error.message}).`,
    );
  }
}

/** Whether `folder` is there and is itself what its path says, and no link to another place. */
function isFolder(top, folder) {
  try {
    // Not joined: that would take a `..` out of the path without a word.
    const path = `${realpathSync(top)}/${folder}`;
    return realpathSync(path) === path && statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** What is wrong with an entry of the list, or nothing. */
function faultOf(top, entry) {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry))
    return "is no object";
  if (Object.keys(entry).sort().join() !== FIELDS.join())
    return `does not have exactly the fields ${FIELDS.join(", ")}`;
  const other = FIELDS.find((field) => typeof entry[field] !== "string");
  if (other !== undefined) return `has a field ${other} that is no text`;
  if (!Object.hasOwn(FOLDERS, entry.kind))
    return "has a kind that is neither unit nor browser";
  if (entry.since !== "change" && entry.since !== "before")
    return "has a since that is neither change nor before";
  if (!entry.test.startsWith("zz read "))
    return "has a title that does not begin with `zz read `";
  if (/[\n\v\f\r\u0085\u2028\u2029]/.test(entry.test))
    return "has a title with a line break";
  if (!FOLDERS[entry.kind].test(entry.folder))
    return `has a folder that is not allowed for ${entry.kind}: ${entry.folder}`;
  if (!isFolder(top, entry.folder))
    return `has a folder that is not there: ${entry.folder}`;
}

/**
 * The entries of the list, once every one has the right form.
 * @returns {Finding[]}
 */
function parseList(top, text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    throw new Stop(2, "The list is no JSON.");
  }
  if (!Array.isArray(list)) throw new Stop(2, "The list is no list of JSON.");
  if (list.length > MOST)
    throw new Stop(
      2,
      `The list has ${list.length} entries, and ${MOST} are the most.`,
    );
  for (const [index, entry] of list.entries()) {
    const fault = faultOf(top, entry);
    if (fault !== undefined)
      throw new Stop(2, `Entry ${index + 1} of the list ${fault}.`);
  }
  return list;
}

/**
 * Runs a command to its end and gives its status and all that it wrote. Whatever it started ends with it,
 * also when it is cut after `seconds` or when this program is stopped.
 */
function run([program, ...words], { cwd, folder, env = {}, seconds }) {
  // A file and no pipe: a pipe stays open as long as any program that was started still has it.
  const written = join(folder, "written.txt");
  const output = openSync(written, "w");
  const started = spawn(program, words, {
    cwd,
    detached: true,
    // With this word in its environment Node runs no test and ends with 0. The tests of this program have it.
    env: { ...process.env, ...env, NODE_TEST_CONTEXT: undefined },
    stdio: ["ignore", output, output],
  });
  closeSync(output);

  const endAll = (signal) => {
    try {
      process.kill(-started.pid, signal);
    } catch {
      // Nothing of it runs any more.
    }
  };
  let wasCut = false;
  const cut =
    seconds === undefined
      ? undefined
      : setTimeout(() => {
          wasCut = true;
          endAll("SIGKILL");
        }, seconds * 1_000);
  let stopped;
  const stop = (signal) => {
    stopped = signal;
    endAll(signal);
  };
  process.on("SIGINT", stop).on("SIGTERM", stop);

  return new Promise((done, fail) => {
    const finish = (status, text) => {
      clearTimeout(cut);
      process.off("SIGINT", stop).off("SIGTERM", stop);
      if (stopped === undefined) done({ status, text, wasCut });
      else fail(new Stop(3, `It was stopped with ${stopped}.`));
    };
    started.once("error", (error) => finish(null, error.message));
    started.once("exit", (status) => {
      endAll("SIGKILL");
      finish(status, readFileSync(written, "utf8"));
    });
  });
}

/** Runs a command without which no test can run. */
async function prepare(what, command, { top, folder }) {
  const { status, text } = await run(command, { cwd: top, folder });
  if (status !== 0) throw new Stop(3, `${what}: ${endOf(text, 1)}`);
}

const build = (setup, folder) =>
  prepare("The apps cannot be built", setup.build, { top: setup.top, folder });

/** The value of a field in what Node writes below a test. Of a value of more lines it is the first. */
function valueOf(details, field) {
  const index = details.findIndex((line) => line.startsWith(`${field}: `));
  if (index === -1) return;
  const value = details[index].slice(field.length + 2);
  if (/^[|>]-?$/.test(value))
    return details
      .slice(index + 1)
      .map((line) => line.trim())
      .find((line) => line !== "");
  return value.replace(/^(['"])(.*)\1$/, "$2");
}

/** The signs of a title that Node writes in another way. A tab gets two `\`, because Node makes it `\t` first and then doubles each `\`. */
const AS_NODE_WRITES = {
  "\b": "\\\\b",
  "\t": "\\\\t",
  "\\": "\\\\",
  "#": "\\#",
};

/**
 * What a report of `node --test --test-reporter=tap` shows of the test with this title.
 * @param {string} report
 * @param {string} title
 * @returns {Run}
 */
export function nodeRun(report, title) {
  const written = title.replace(/[\b\t\\#]/g, (sign) => AS_NODE_WRITES[sign]);
  const nothing = (why) => ({ shown: "nothing", why, wrote: report });

  const lines = report.split("\n");
  for (let index = 0; index < lines.length; index++) {
    // What a test writes itself has a `#` before it, so it is never taken for a line of Node's.
    const found =
      /^( *)(not ok|ok) \d+ - (.*?)(?: # (SKIP|TODO)(?: .*)?)?$/.exec(
        lines[index],
      );
    if (found === null) continue;
    const [, indent, result, name, mark] = found;
    // What stands below a test is passed over as a whole: a message can have a line like those of Node's.
    const details = [];
    if (lines[index + 1] === `${indent}  ---`)
      for (
        index += 2;
        index < lines.length && lines[index] !== `${indent}  ...`;
        index++
      )
        details.push(lines[index].slice(indent.length + 2));
    if (name !== written) continue;

    if (mark === "SKIP") return nothing("it was skipped");
    if (result === "ok") return { shown: "passed", why: "", wrote: report };
    if (
      valueOf(details, "code") === "ERR_ASSERTION" ||
      valueOf(details, "failureType") === "testTimeoutFailure"
    )
      return { shown: "red", why: "", wrote: report };
    return nothing(valueOf(details, "error") ?? "it failed without an error");
  }
  // A file that does not load has its error among what it wrote.
  const error = /^# (\w*Error(?: \[\w+\])?: .*)$/m.exec(report);
  return nothing(error?.[1] ?? "no test has this title");
}

/**
 * What a report of Playwright's reporter `json` shows of the test with this title, for each time it ran.
 * @param {string} report
 * @param {string} title
 * @returns {Run[]}
 */
export function playwrightRuns(report, title) {
  const { suites = [], errors = [] } = JSON.parse(report);
  const textOf = (error) => stripVTControlCharacters(error.message ?? "");

  const resultsIn = (suite) => [
    ...(suite.specs ?? [])
      .filter((spec) => spec.title === title)
      .flatMap((spec) => spec.tests.flatMap((test) => test.results)),
    ...(suite.suites ?? []).flatMap(resultsIn),
  ];
  const runs = suites.flatMap(resultsIn).map((result) => {
    const messages = (result.errors ?? []).map(textOf);
    const wrote = [
      ...[...(result.stdout ?? []), ...(result.stderr ?? [])].map(
        ({ text }) => text ?? "",
      ),
      ...messages.map((message) => `${message}\n`),
    ].join("");
    if (result.status === "passed") return { shown: "passed", why: "", wrote };
    if (
      result.status === "timedOut" ||
      (result.status === "failed" &&
        // An `expect` with words of its own has them on the first line, and its own line follows.
        messages.some((message) => /^(Error: )?expect\(/m.test(message)))
    )
      return { shown: "red", why: "", wrote };
    const why =
      result.status === "skipped"
        ? "it was skipped"
        : (messages[0]?.split("\n")[0] ?? `its status is ${result.status}`);
    return { shown: "nothing", why, wrote };
  });
  if (runs.length > 0) return runs;
  const why =
    errors.length > 0
      ? textOf(errors[0]).split("\n")[0]
      : "no test has this title";
  return [{ shown: "nothing", why, wrote: "" }];
}

/**
 * Runs a test of Node's three times.
 * @returns {Promise<Run[]>}
 */
async function tryUnit({ top }, finding, file, folder) {
  const owner =
    finding.folder === "tools"
      ? ""
      : finding.folder.split("/").slice(0, 2).join("/");
  // Node takes the path for a pattern, and the folder of a page can be called `[[...page]]`.
  const path = file
    .slice(owner === "" ? 0 : owner.length + 1)
    .replace(/[*?[{(]/g, "[$&]");
  const runs = [];
  while (runs.length < RUNS) {
    const { text, wasCut } = await run(
      [
        process.execPath,
        "--test",
        "--test-timeout=30000",
        "--test-force-exit",
        "--test-reporter=tap",
        path,
      ],
      { cwd: join(top, owner), folder, seconds: SECONDS },
    );
    const shown = nodeRun(text, finding.test);
    if (wasCut && shown.shown === "nothing")
      shown.why = `it was cut after ${SECONDS} seconds`;
    runs.push(shown);
  }
  return runs;
}

/**
 * Runs a test of the browser three times. The apps are built already.
 * @returns {Promise<Run[]>}
 */
async function tryBrowser({ top, browser }, finding, file, folder) {
  const path = join(folder, "report.json");
  rmSync(path, { force: true });
  const { text } = await run(
    [
      ...browser,
      file,
      `--repeat-each=${RUNS}`,
      "--workers=1",
      "--reporter=json",
    ],
    { cwd: top, folder, env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path } },
  );
  if (!existsSync(path))
    throw new Stop(
      3,
      `The tests of the browser cannot be started: ${endOf(text, 1)}`,
    );
  const report = readFileSync(path, "utf8");
  // Playwright tells it as a failure of each test that asks for a page.
  const missing = /"message": *"(Error: browserType\.(?:launch|connect): )/;
  if (missing.test(report)) throw new Stop(3, "No browser can be started.");
  return playwrightRuns(report, finding.test);
}

/** Puts the test into its folder, runs it three times and takes it away. */
async function tryFinding(setup, finding, number, folder) {
  const ending = finding.kind === "unit" ? "test" : "spec";
  const file = `${finding.folder}/zz-read-${number}.${ending}.ts`;
  const path = join(setup.top, file);
  // Beside the files of `main` the folder can be missing.
  mkdirSync(join(setup.top, finding.folder), { recursive: true });
  try {
    writeFileSync(path, finding.source);
    return await (finding.kind === "unit" ? tryUnit : tryBrowser)(
      setup,
      finding,
      file,
      folder,
    );
  } finally {
    rmSync(path, { force: true });
    rmSync(`${path}-snapshots`, { recursive: true, force: true });
  }
}

const isRed = (runs) =>
  runs.length >= RUNS && runs.every(({ shown }) => shown === "red");

/** Tries the tests of these numbers once more beside the files of `main`, and gives the numbers of those that are red there too. */
async function redOnMain(setup, findings, numbers, folder) {
  const git = (...words) =>
    spawnSync("git", words, { cwd: setup.top, encoding: "utf8" });
  const base = git("merge-base", "HEAD", "origin/main");
  if (base.status !== 0)
    throw new Stop(
      3,
      "origin/main is not there, or it has no commit in common with HEAD.",
    );
  const top = join(folder, "main");
  const red = new Set();
  try {
    const added = git("worktree", "add", "--detach", top, base.stdout.trim());
    if (added.status !== 0)
      throw new Stop(
        3,
        `The files of main cannot be laid out: ${endOf(added.stderr ?? "", 1)}`,
      );
    const main = { ...setup, top };
    await prepare("The packages of main cannot be installed", setup.install, {
      top,
      folder,
    });
    if (numbers.some((number) => findings[number - 1].kind === "browser"))
      await build(main, folder);
    for (const number of numbers)
      if (isRed(await tryFinding(main, findings[number - 1], number, folder)))
        red.add(number);
  } finally {
    git("worktree", "remove", "--force", top);
  }
  return red;
}

/** The lines about a test, and whether it is red by this change. */
function verdictOf(finding, runs, wasBefore) {
  const title = lineOf(finding.test);
  const notRed = (why) => ({ isRed: false, text: `not red: ${title}: ${why}` });

  const broken = runs.find(({ shown }) => shown === "nothing");
  if (broken !== undefined)
    return notRed(`it did not run: ${lineOf(broken.why)}`);
  if (runs.length < RUNS)
    return notRed(
      `it did not run: only ${runs.length} of ${RUNS} runs are in the report`,
    );
  if (!isRed(runs)) {
    const passed = runs.filter(({ shown }) => shown === "passed").length;
    return notRed(`passed in ${passed} of ${runs.length} runs`);
  }
  if (wasBefore) return notRed(`main had it before: ${lineOf(finding.loses)}`);
  return {
    isRed: true,
    text: [
      `red: ${title} (${finding.folder}): ${lineOf(finding.loses)}`,
      `promised: ${lineOf(finding.promise)}`,
      endOf(runs.at(-1).wrote, LINES),
    ].join("\n"),
  };
}

/** Runs the tests of the list and gives what is said about them. */
async function judge(setup, findings, folder) {
  for (const path of globSync(
    ["{apps,packages}/*/{src,browser}/**/zz-read-*", "tools/zz-read-*"],
    { cwd: setup.top },
  ))
    if (OWN_FILE.test(path))
      rmSync(join(setup.top, path), { recursive: true, force: true });

  // Before any test is written: its file would count as a change of the app.
  if (findings.some(({ kind }) => kind === "browser"))
    await build(setup, folder);
  const tried = [];
  for (const [index, finding] of findings.entries())
    tried.push(await tryFinding(setup, finding, index + 1, folder));

  const older = [...findings.keys()]
    .filter((index) => findings[index].since === "before")
    .filter((index) => isRed(tried[index]))
    .map((index) => index + 1);
  const before =
    older.length > 0
      ? await redOnMain(setup, findings, older, folder)
      : new Set();

  const verdicts = findings.map((finding, index) =>
    verdictOf(finding, tried[index], before.has(index + 1)),
  );
  const red = verdicts.filter((verdict) => verdict.isRed).length;
  return {
    status: red > 0 ? 1 : 0,
    output: [
      `read-check: ${red} of ${findings.length} red`,
      ...verdicts.map(({ text }) => text),
    ].join("\n"),
    error: "",
  };
}

/**
 * Does what the program does for a call with these words, and gives the status and what to say on both outputs.
 * @param {string[]} words
 * @param {Setup} setup
 * @returns {Promise<{ status: number; output: string; error: string }>}
 */
export async function readCheck(words, setup) {
  let folder;
  try {
    const findings = parseList(setup.top, readCall(words));
    folder = realpathSync(mkdtempSync(join(tmpdir(), "frame-read-")));
    return await judge(setup, findings, folder);
  } catch (error) {
    // Never the status 1, with which Node itself ends on an error: it would say that the change has a fault.
    return error instanceof Stop
      ? { status: error.status, output: "", error: lineOf(error.message) }
      : {
          status: 3,
          output: "",
          error: lineOf(`The tests could not be tried: ${error.message}`),
        };
  } finally {
    if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { status, output, error } = await readCheck(process.argv.slice(2), {
    top: join(import.meta.dirname, ".."),
    ...COMMANDS,
  });
  if (output !== "") console.log(output);
  if (error !== "") console.error(error);
  process.exitCode = status;
}
