// A whole second copy of this repository in a temporary folder, for a test that changes or breaks an app.

import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { copyFile, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

import { AppEnded, startApp } from "./start-app.ts";

const ROOT = join(import.meta.dirname, "..");

type Words = Readonly<Record<string, string>>;

export interface Started {
  address: string;
  /** All that the app has written so far, on both outputs. */
  written(): string;
  /** Ends every process of the app and comes back when they are gone. */
  stop(): Promise<void>;
}

export interface Trial {
  /** The top folder of the copy. */
  folder: string;
  /** Writes a file, whole at once: beside its place first, and then renamed. */
  write(path: string, text: string): Promise<void>;
  /** Runs the script `dev` of an app. */
  dev(app: string, words?: Words): Promise<Started>;
  /** Runs the script `build` of an app, and throws its words when it fails. */
  build(app: string): Promise<void>;
  /** Starts what `build` made. */
  start(app: string, words?: Words): Promise<Started>;
  /** Ends what still runs and takes the copy away. */
  remove(): Promise<void>;
}

/** Makes a trial project with these files in it, texts by their path. */
export async function trialProject(files: Words = {}): Promise<Trial> {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "frame-trial-")));
  const programs: Program[] = [];
  const starts: Promise<Started>[] = [];

  // A test that runs out of time never comes to its `finally`. Nothing can be waited for here.
  const removeAtExit = () => {
    for (const program of programs) program.signal("SIGKILL");
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  };
  process.once("exit", removeAtExit);
  exitOnSignals();

  const run = (
    command: string,
    args: readonly string[],
    place: string,
    words: Words,
  ) => {
    const program = programOf(command, args, place, words);
    programs.push(program);
    return program;
  };

  /** Runs a script of an app as it stands in its package.json, without pnpm and Nx between. */
  const runScript = (app: string, name: string, words: Words = {}) => {
    const place = join(folder, "apps", app);
    // Read at once, so that `remove` knows of the program as soon as it was asked for.
    const { scripts } = JSON.parse(
      readFileSync(join(place, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    const script = scripts[name];
    if (script === undefined) throw new Error(`${app} has no script ${name}.`);
    const path = [
      join(place, "node_modules/.bin"),
      join(folder, "node_modules/.bin"),
      process.env.PATH,
    ].join(delimiter);
    return run("/bin/sh", ["-c", script], place, { PATH: path, ...words });
  };

  const trial: Trial = {
    folder,

    async write(path, text) {
      const file = join(folder, path);
      await mkdir(dirname(file), { recursive: true });
      // A name that no app takes for one of its files.
      await writeFile(`${file}.part`, text);
      await rename(`${file}.part`, file);
    },

    async dev(app, words) {
      const server = runScript(app, "dev", { PORT: "0", ...words });
      const ended = server.ended.then((status): never => {
        throw new AppEnded(app, status, server.errors());
      });
      const port = await Promise.race([
        server.find(/Local: +http:\/\/localhost:(\d+)/),
        ended,
      ]);
      const address = `http://127.0.0.1:${port}`;
      // Next.js names the address before it runs what the app does at its start, and that can still end the app.
      let answered = false;
      while (!answered) {
        answered = await answers(address);
        if (server.isOver()) await ended;
      }
      return { address, written: server.written, stop: server.stop };
    },

    async build(app) {
      const build = runScript(app, "build");
      const status = await build.ended;
      if (status !== 0)
        throw new Error(
          `The build of ${app} ended with ${status}:\n${build.written()}`,
        );
    },

    start(app, words) {
      const start = startApp(app, words, folder).then(
        ({ address, written, stop, gone }) => ({
          address,
          written,
          stop: () => {
            stop();
            return gone;
          },
        }),
      );
      starts.push(start);
      return start;
    },

    async remove() {
      await Promise.all(programs.map((program) => program.stop()));
      for (const start of await Promise.allSettled(starts))
        if (start.status === "fulfilled") await start.value.stop();
      await rm(folder, { recursive: true, force: true });
      process.off("exit", removeAtExit);
    },
  };

  try {
    await copyTo(folder);
    for (const [path, text] of Object.entries(files))
      await trial.write(path, text);

    // By itself pnpm looks for its store beside the folder it runs in, and a temporary folder can lie on another disk.
    const { storeDir } = JSON.parse(
      readFileSync(join(ROOT, "node_modules/.modules.yaml"), "utf8"),
    ) as { storeDir: string };
    const install = run(
      "pnpm",
      ["install", "--frozen-lockfile", "--offline", "--store-dir", storeDir],
      folder,
      {},
    );
    const status = await install.ended;
    if (status !== 0)
      throw new Error(
        `pnpm install ended with ${status}:\n${install.written()}`,
      );
  } catch (error) {
    await trial.remove();
    throw error;
  }
  return trial;
}

/** Copies every file that git knows or would take, but nothing below a folder `browser`: no trial project runs those tests. */
async function copyTo(folder: string): Promise<void> {
  const paths = execFileSync(
    "git",
    ["ls-files", "-z", "-c", "-o", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8" },
  )
    .split("\0")
    .filter(
      (path) =>
        path !== "" &&
        !/(^|\/)browser\//.test(path) &&
        // git still names a file that was taken away and not committed yet.
        existsSync(join(ROOT, path)),
    );
  await Promise.all(
    paths.map(async (path) => {
      const file = join(folder, path);
      await mkdir(dirname(file), { recursive: true });
      await copyFile(join(ROOT, path), file);
    }),
  );
}

/** Whether anything answers at an address. */
async function answers(address: string): Promise<boolean> {
  try {
    const answer = await fetch(address, { redirect: "manual" });
    await answer.body?.cancel();
    return true;
  } catch {
    return false;
  }
}

interface Program {
  written: () => string;
  errors: () => string;
  /** What the first group of `form` holds, once a line of the output has that form. */
  find: (form: RegExp) => Promise<string>;
  /** The status it ended with, null where a signal ended it, once nobody can write to its outputs any more. */
  ended: Promise<number | null>;
  isOver: () => boolean;
  /** Sends a signal to every process of it. */
  signal: (name: NodeJS.Signals) => void;
  stop: () => Promise<void>;
}

/** Starts a program in a group of its own, so that what it starts itself ends with it. */
function programOf(
  command: string,
  args: readonly string[],
  cwd: string,
  words: Words,
): Program {
  const child = spawn(command, args, {
    cwd,
    // Next.js tells its makers how it is used from a process outside of the group, which goes on after the end.
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...words },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let output = "";
  let written = "";
  let errors = "";
  let over = false;
  child.stdout.setEncoding("utf8").on("data", (text: string) => {
    output += text;
    written += text;
  });
  child.stderr.setEncoding("utf8").on("data", (text: string) => {
    errors += text;
    written += text;
  });

  const signal = (name: NodeJS.Signals) => {
    if (over || child.pid === undefined) return;
    try {
      process.kill(-child.pid, name);
    } catch {
      // Nobody is left in the group.
    }
  };
  // What the first process leaves behind would hold the outputs open.
  child.once("exit", () => signal("SIGTERM"));
  const ended = new Promise<number | null>((done, fail) => {
    child.once("error", fail);
    child.once("close", (status) => {
      over = true;
      done(status);
    });
  });

  return {
    written: () => written,
    errors: () => errors,
    find: (form) =>
      new Promise((found) => {
        const look = () => {
          // The last line can be there in half.
          const lines = output.slice(0, output.lastIndexOf("\n") + 1);
          const part = form.exec(lines)?.[1];
          if (part === undefined) return;
          child.stdout.off("data", look);
          found(part);
        };
        child.stdout.on("data", look);
      }),
    ended,
    isOver: () => over,
    signal,
    stop: async () => {
      signal("SIGTERM");
      // Where it could not even be started, whoever asked for it has the error.
      await ended.catch(() => null);
    },
  };
}

/** A signal ends a process without its `exit`, and a program in another group does not get it. Where somebody already listens, it is theirs. */
function exitOnSignals(): void {
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    if (process.listenerCount(signal) === 0)
      process.once(signal, () => process.exit(1));
}
