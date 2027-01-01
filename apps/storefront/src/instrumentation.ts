// This file stands in both apps, byte for byte.

/** Next.js calls this once, when a server starts, and not when it builds the app. */
export async function register(): Promise<void> {
  // The import stands inside the condition: Next.js builds this file a second time for a runtime without Node.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { start } = await import("./server/start.ts");
    start();
  }
}
