// This file stands in both apps, byte for byte.

import { SettingFaults } from "./setting.ts";
import { settings, withoutEngine } from "./settings.ts";

/** Checks the settings when a server starts, and ends it where one is missing or wrong. */
export function start(): void {
  try {
    settings();
  } catch (error) {
    if (!(error instanceof SettingFaults)) throw error;
    for (const fault of error.faults) process.stderr.write(`${fault}\n`);
    // An error that is thrown here would leave the server running, and it would answer 500 to everything.
    process.exit(1);
  }
  const sentence = withoutEngine();
  if (sentence !== null) process.stdout.write(`${sentence}\n`);
}
