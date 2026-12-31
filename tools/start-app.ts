import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createInterface } from "node:readline";

/** Starts the build of an app on a free port of this computer, with `words` in its environment, and gives its address. */
export async function startApp(
  app: string,
  words: Readonly<Record<string, string>> = {},
): Promise<{ address: string; stop: () => void }> {
  const folder = join(import.meta.dirname, "../apps", app);
  const next = createRequire(join(folder, "package.json")).resolve(
    "next/dist/bin/next",
  );
  const server = spawn(
    process.execPath,
    [next, "start", "--hostname", "127.0.0.1", "--port", "0"],
    {
      cwd: folder,
      env: { ...process.env, ...words },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const stop = () => {
    server.kill();
  };
  process.once("exit", stop);
  const address = await new Promise<string>((found, failed) => {
    server.once("exit", (status) =>
      failed(
        new Error(`${app} ended with ${status} before it had an address.`),
      ),
    );
    createInterface(server.stdout).on("line", (line) => {
      const local = /Local: +(http:\/\/127\.0\.0\.1:\d+)/.exec(line);
      if (local?.[1] !== undefined) found(local[1]);
    });
  });
  return { address, stop };
}
