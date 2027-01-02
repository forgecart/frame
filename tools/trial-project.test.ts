import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { AppEnded } from "./start-app.ts";
import { trialProject } from "./trial-project.ts";

/** Longer than a slow computer needs, so that an app that never answers fails its test. */
const timeout = 180_000;

const pageWith = (heading: string) =>
  `export default function Page() {\n  return <h1>${heading}</h1>;\n}\n`;

test(
  "a page written into a trial project that runs is shown without a new start, and nothing is left at the end",
  { timeout },
  async (t) => {
    const trial = await trialProject();
    t.after(() => trial.remove());
    const app = await trial.dev("storefront");

    /** Asks for the page until it has this heading, and gives the status of that answer. */
    const statusWith = async (heading: string) => {
      for (;;) {
        const answer = await fetch(`${app.address}/about`, {
          signal: t.signal,
        });
        const html = await answer.text();
        if (html.includes(`<h1>${heading}</h1>`)) return answer.status;
      }
    };
    const page = "apps/storefront/src/app/(custom)/about/page.tsx";
    await trial.write(page, pageWith("About us"));
    assert.equal(await statusWith("About us"), 200);
    await trial.write(page, pageWith("Who we are"));
    assert.equal(await statusWith("Who we are"), 200);

    await app.stop();
    await assert.rejects(fetch(app.address), (error: Error) => {
      assert.equal((error.cause as { code?: string }).code, "ECONNREFUSED");
      return true;
    });
    await trial.remove();
    assert.equal(existsSync(trial.folder), false);
  },
);

test(
  "an app that ends by itself is told with its status and its words",
  { timeout },
  async (t) => {
    const trial = await trialProject();
    t.after(() => trial.remove());
    await assert.rejects(
      trial.dev("storefront", { FORGECART_PLACE: "home" }),
      (error) => {
        assert.ok(error instanceof AppEnded);
        assert.equal(error.status, 1);
        assert.match(error.errors, /FORGECART_PLACE is wrong/);
        return true;
      },
    );
  },
);
