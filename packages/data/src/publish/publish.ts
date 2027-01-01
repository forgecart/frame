/** Why a publish or a preparation failed: a code, and words for a person. */
interface Failure {
  readonly code: string;
  readonly text: string;
}

/** The publish that was started last. `newer` stands for a word that the engine knows and this code does not. */
export interface LastPublish {
  readonly id: string;
  readonly versionId: string;
  readonly state:
    | "waiting"
    | "building"
    | "starting"
    | "live"
    | "failed"
    | "replaced"
    | "newer";
  readonly startedAt: Date;
  readonly failure: Failure | null;
}

/** What comes before a publish: the project is saved and looked through. */
export interface Preparation {
  readonly state: "running" | "ready" | "failed" | "newer";
  /** When it was asked for. It names the preparation, for it has no id. */
  readonly preparedAt: Date;
  readonly versionId: string | null;
  readonly failure: Failure | null;
  /** At most 50 names. `withheldCount` is the true number. */
  readonly withheldPaths: readonly string[];
  readonly withheldCount: number;
}

/** What the engine tells. */
export interface DeploymentTold {
  readonly updatedAt: Date;
  readonly address: string | null;
  readonly live: {
    readonly id: string;
    readonly publishedAt: Date | null;
  } | null;
  readonly last: LastPublish | null;
  readonly preparation: Preparation | null;
  readonly takenDown: boolean;
}

/** What the page reads. */
export interface PublishState {
  readonly step:
    "idle" | "preparing" | "waiting" | "building" | "starting" | "failed";
  /** Where the live site is seen; missing while nothing is live. */
  readonly address?: string;
  /** When the live site was published. */
  readonly publishedAt?: Date;
  /** Only in the step `failed`. */
  readonly failure?: PublishFailure;
}

export interface PublishFailure {
  readonly code: string;
  readonly text: string;
  /** The files that stop the publish, at most 50. `pathCount` is the true number. */
  readonly paths: readonly string[];
  readonly pathCount: number;
}

/** Whom a publish is asked of. A call that fails throws a `DataFault`. */
export interface PublishCalls {
  /**
   * Tells `take` how the publish stands, at once and after each change, until
   * `signal` ends. `null` means that nobody has prepared or published anything in
   * this shop; `how` says whether the connection stands at this moment. A
   * connection that fails throws a `DataFault`.
   */
  watchDeployment(
    take: (told: DeploymentTold | null, how: "following" | "waiting") => void,
    signal: AbortSignal,
  ): Promise<void>;
  /** Saves the project. Answers at once, mostly with a preparation that is `running`. */
  prepare(): Promise<DeploymentTold>;
  /** Publishes a saved version. The same id once more is answered with the same publish. */
  publish(publicationId: string, versionId: string): Promise<LastPublish>;
  /** How the publish stands at this moment; `null` as in `watchDeployment`. */
  readDeployment(): Promise<DeploymentTold | null>;
}

function isNewer(preparation: Preparation, last: LastPublish | null): boolean {
  return last === null || preparation.preparedAt > last.startedAt;
}

/** How far the publish is, and why it failed: the first rule that fits counts. */
function stepOf({
  last,
  preparation,
}: DeploymentTold): Pick<PublishState, "step" | "failure"> {
  if (
    last?.state === "waiting" ||
    last?.state === "building" ||
    last?.state === "starting"
  )
    return { step: last.state };
  if (preparation?.state === "running") return { step: "preparing" };
  if (
    preparation !== null &&
    isNewer(preparation, last) &&
    (preparation.state === "failed" ||
      (preparation.state === "ready" && preparation.withheldCount > 0))
  )
    return {
      step: "failed",
      failure: {
        code: preparation.failure?.code ?? "",
        text: preparation.failure?.text ?? "",
        paths: preparation.withheldPaths,
        pathCount: preparation.withheldCount,
      },
    };
  if (last?.state === "failed")
    return {
      step: "failed",
      failure: {
        code: last.failure?.code ?? "",
        text: last.failure?.text ?? "",
        paths: [],
        pathCount: 0,
      },
    };
  return { step: "idle" };
}

/** Where the live site is seen and since when. It does not depend on the step: a newer publish takes nothing of it. */
export function siteOf({
  address,
  live,
  takenDown,
}: DeploymentTold): Pick<PublishState, "address" | "publishedAt"> {
  if (live === null || takenDown) return {};
  return {
    ...(address !== null && { address }),
    ...(live.publishedAt !== null && { publishedAt: live.publishedAt }),
  };
}

/** The one state that the page reads, from what the engine told. */
export function publishState(told: DeploymentTold | null): PublishState {
  if (told === null) return { step: "idle" };
  return { ...stepOf(told), ...siteOf(told) };
}

/** The address of the live site; null while nothing is live, or nothing is known. */
export function goToSite(state: PublishState | null): string | null {
  return state?.address ?? null;
}
