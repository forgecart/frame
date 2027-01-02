import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout } from "node:timers/promises";

/** An app that ended before it answered. */
export class AppEnded extends Error {
  override readonly name = "AppEnded";
  /** Null where a signal ended it. */
  readonly status: number | null;
  /** What the app wrote on standard error. */
  readonly errors: string;

  constructor(app: string, status: number | null, errors: string) {
    super(`${app} ended with ${status} before it answered.`);
    this.status = status;
    this.errors = errors;
  }
}

/**
 * Starts the build of an app on a free port of this computer, with `words` in its environment, and gives its address once
 * it answers there. `written` gives all that the app has written so far, on both outputs, and `gone` comes when the app has
 * ended. Throws `AppEnded` when it ends first. `root` is the top folder of the project whose build it starts.
 */
export async function startApp(
  app: string,
  words: Readonly<Record<string, string>> = {},
  root: string = join(import.meta.dirname, ".."),
): Promise<{
  address: string;
  stop: () => void;
  written: () => string;
  gone: Promise<void>;
}> {
  const folder = join(root, "apps", app);
  const next = createRequire(join(folder, "package.json")).resolve(
    "next/dist/bin/next",
  );
  const server = spawn(
    process.execPath,
    [next, "start", "--hostname", "127.0.0.1", "--port", "0"],
    {
      cwd: folder,
      env: { ...process.env, ...words },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const stop = () => {
    server.kill();
  };
  process.once("exit", stop);

  let written = "";
  let errors = "";
  server.stdout.setEncoding("utf8").on("data", (text: string) => {
    written += text;
  });
  server.stderr.setEncoding("utf8").on("data", (text: string) => {
    written += text;
    errors += text;
    process.stderr.write(text);
  });
  // `exit` can come before the last lines are read; `close` comes after them.
  const ended = new Promise<AppEnded>((done) => {
    server.once("close", (status) => done(new AppEnded(app, status, errors)));
  });

  const named = new Promise<string>((found) => {
    createInterface(server.stdout).on("line", (line) => {
      const local = /Local: +(http:\/\/127\.0\.0\.1:\d+)/.exec(line);
      if (local?.[1] !== undefined) found(local[1]);
    });
  });
  const address = await Promise.race([named, ended]);
  if (address instanceof AppEnded) throw address;

  const gone = ended.then(() => undefined);
  // Next.js names the address before it runs what the app does at its start, and that can still end the app.
  const answer = await Promise.race([answerOf(address), ended]).catch(
    async (error: unknown) => {
      // Whoever asked for the app gets nothing to stop it with.
      stop();
      await gone;
      throw error;
    },
  );
  if (answer instanceof AppEnded) throw answer;
  return { address, stop, written: () => written, gone };
}

/** Asks an address once and waits for any answer. */
async function answerOf(address: string): Promise<void> {
  try {
    const answer = await fetch(address, { redirect: "manual" });
    await answer.body?.cancel();
  } catch (error) {
    // Most likely the app has just ended: that is heard a moment later, and it says more than this error.
    await setTimeout(5_000, undefined, { ref: false });
    throw error;
  }
}
