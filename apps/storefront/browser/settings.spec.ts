import { expect, test } from "@playwright/test";

import { AppEnded, startApp } from "../../../tools/start-app.ts";

/**
 * Every setting that the app reads, all of them missing. Next.js takes from a file `.env` only what the environment does
 * not have, so the settings of whoever runs the tests change nothing.
 */
const NOTHING = {
  FORGECART_PLACE: "",
  FORGECART_ENGINE_URL: "",
  FORGECART_CREDENTIAL: "",
  FORGECART_PUBLIC_ORIGIN: "",
  FORGECART_DASHBOARD_URL: "",
  FORGECART_DEV_ORIGINS: "",
  FORGECART_ERRORS_URL: "",
};

const LIVE = {
  ...NOTHING,
  FORGECART_PLACE: "live",
  FORGECART_ENGINE_URL: "https://engine.example",
  FORGECART_CREDENTIAL: "key-of-the-test",
  FORGECART_PUBLIC_ORIGIN: "https://shop.example",
  FORGECART_DASHBOARD_URL: "https://sign-in.example",
};

test("APPC-0006 a build without a needed setting ends with status 1 and names it", async () => {
  for (const [words, sentence] of [
    [
      { ...LIVE, FORGECART_ENGINE_URL: "" },
      "FORGECART_ENGINE_URL is missing: where this app calls the engine.",
    ],
    [
      { ...LIVE, FORGECART_PLACE: "home" },
      "FORGECART_PLACE is wrong: it has to be workspace, live or own-machine.",
    ],
  ] as const) {
    const ended = await startApp("storefront", words).then(
      ({ stop }) => stop(),
      (error: unknown) => error,
    );
    if (!(ended instanceof AppEnded)) throw new Error("The app did not end.");
    expect(ended.status).toBe(1);
    // Node can write a warning of its own there.
    const lines = ended.errors.split("\n");
    expect(lines.filter((line) => line.startsWith("FORGECART_"))).toEqual([
      sentence,
    ]);
  }
});

test("APPC-0007 a build without any setting starts, goes on answering and says that no engine is named", async ({
  request,
}) => {
  const app = await startApp("storefront", NOTHING);
  try {
    for (const call of ["first", "second"]) {
      const answer = await request.get(app.address, { maxRedirects: 0 });
      expect(answer.status(), call).toBeLessThan(500);
    }
    const sentence =
      "No engine is named, so this app asks none. FORGECART_ENGINE_URL and FORGECART_CREDENTIAL name it.";
    expect(app.written().split(sentence)).toHaveLength(2);
  } finally {
    app.stop();
  }
});
