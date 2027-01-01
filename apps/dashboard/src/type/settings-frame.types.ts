import type { SettingsNavScope } from "./settings.types.ts";

/** One row of the Settings menu as the frame draws it: a `SettingsNavItem` (`settings.types.ts`) with its name and its band. */
export interface SettingsFrameRow {
  /** The row's path under Settings, segments joined (`sales-channels`) — its test id. */
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  /** The whole address the row opens. */
  readonly url: string;
  /** The label of the band the row sits in — drawn beside the open row's name in the compact control. */
  readonly band: string;
}

/** A band's cluster of rows; an empty title draws no sub-header. */
export interface SettingsFrameGroup {
  readonly title: string;
  readonly rows: readonly SettingsFrameRow[];
}

/** A scope band of the Settings menu — Store, Account — as the frame draws it. */
export interface SettingsFrameBand {
  readonly scope: SettingsNavScope;
  readonly label: string;
  readonly caption: string;
  readonly icon: string;
  readonly groups: readonly SettingsFrameGroup[];
}
