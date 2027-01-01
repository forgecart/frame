import { DataFault } from "../fault.ts";
import { sampleAnswers } from "../person/sample.ts";
import type { SampleState } from "../sample-data.ts";
import type {
  DeploymentTold,
  LastPublish,
  Preparation,
  PublishCalls,
} from "./publish.ts";

/** The states of the sample data that show a publish. The person and the shop are the ones of `signed-in`. */
export const PUBLISH_STATES = [
  /** Nobody has published anything. */
  "publish-never",
  /** The last publish is live. */
  "publish-live",
  /** A publish is on its way and stays there; the one before it is live. */
  "publish-waiting",
  "publish-building",
  "publish-starting",
  /** The last publish failed; the one before it is live. */
  "publish-failed",
  /** The first publish failed, so nothing is live. */
  "publish-failed-first",
  /** One is live, and files stop the next: 3 of them, or more than are named. */
  "publish-files",
  "publish-many-files",
  /** The connection ends while a publish runs, and is opened again once it is live. */
  "publish-cut",
  /** The person may only look at the publish. */
  "publish-read-only",
  /** The person may not even do that. */
  "publish-not-allowed",
] as const;

const FIRST: LastPublish = {
  id: "publish-1",
  versionId: "version-1",
  state: "live",
  startedAt: new Date("2026-05-31T11:58:00Z"),
  failure: null,
};

/** When everything that is live was published. */
const PUBLISHED_AT = new Date("2026-05-31T12:00:00Z");

const LIVE: DeploymentTold = {
  updatedAt: PUBLISHED_AT,
  address: "https://blue-cups.shop.example",
  live: { id: FIRST.id, publishedAt: PUBLISHED_AT },
  last: FIRST,
  preparation: null,
  takenDown: false,
};

/** One more publish after the one that is live. */
function withNext(
  state: LastPublish["state"],
  failure: LastPublish["failure"] = null,
): DeploymentTold {
  return {
    ...LIVE,
    updatedAt: new Date("2026-06-01T09:01:00Z"),
    last: {
      id: "publish-2",
      versionId: "version-2",
      state,
      startedAt: new Date("2026-06-01T09:00:00Z"),
      failure,
    },
  };
}

const FAILED = withNext("failed", {
  code: "sample.build_failed",
  text: "The site could not be built.",
});

/** A preparation after the publish that is live. It left `count` files out and names the first 50. */
function withFiles(count: number): DeploymentTold {
  const preparation: Preparation = {
    state: "ready",
    preparedAt: new Date("2026-06-01T09:00:00Z"),
    versionId: "version-2",
    failure: null,
    withheldPaths: Array.from(
      { length: Math.min(count, 50) },
      (_, index) => `src/pages/page-${index + 1}.tsx`,
    ),
    withheldCount: count,
  };
  return { ...LIVE, updatedAt: new Date("2026-06-01T09:01:00Z"), preparation };
}

/** What is told at the first connection, where it is not that the site is live. */
const TOLD: Partial<Record<SampleState, DeploymentTold | null>> = {
  "second-person": null,
  "shop-without-name": null,
  "publish-never": null,
  "publish-waiting": withNext("waiting"),
  "publish-building": withNext("building"),
  "publish-starting": withNext("starting"),
  "publish-failed": FAILED,
  "publish-failed-first": { ...FAILED, address: null, live: null },
  "publish-files": withFiles(3),
  "publish-many-files": withFiles(53),
  "publish-cut": withNext("building"),
};

/** What is told once the publish of `publish-cut` is live. */
const AFTER_CUT: DeploymentTold = {
  ...withNext("live"),
  updatedAt: new Date("2026-06-01T09:02:00Z"),
  live: { id: "publish-2", publishedAt: PUBLISHED_AT },
};

/** Waits until `signal` ends, or for `ms` where that is given and over first. */
function stay(signal: AbortSignal, ms?: number): Promise<void> {
  return new Promise((over) => {
    const timer = ms === undefined ? undefined : setTimeout(end, ms);
    function end(): void {
      clearTimeout(timer);
      signal.removeEventListener("abort", end);
      over();
    }
    if (signal.aborted) end();
    else signal.addEventListener("abort", end);
  });
}

/** A made-up publish that stands as `state` says. */
export function samplePublish(state: SampleState): PublishCalls {
  const { reachSignedIn } = sampleAnswers(state);
  const told = TOLD[state];
  const first = told === undefined ? LIVE : told;
  /** How many connections of these calls were open so far. */
  let connections = 0;

  return {
    async watchDeployment(take, signal) {
      await reachSignedIn();
      if (signal.aborted) return;
      connections += 1;
      if (state !== "publish-cut") {
        take(first, "following");
        await stay(signal);
      } else if (connections > 1) {
        take(AFTER_CUT, "following");
        await stay(signal);
      } else {
        take(first, "following");
        await stay(signal, 1_000);
        if (!signal.aborted)
          throw new DataFault({ code: "unavailable", kind: "no-answer" });
      }
    },
  };
}
