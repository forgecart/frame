/** A single navigable settings page within the side menu. */
export interface SettingsNavItem {
  label: string;
  icon: string;
  /** The whole address of the page. */
  link: string;
  /**
   * The right the signed-in person must hold for this item to render. Omitted
   * items always show.
   */
  permission?: string;
}

/** A labelled cluster of items within a band; an empty title renders no sub-header. */
export interface SettingsNavGroup {
  title: string;
  items: SettingsNavItem[];
}

export type SettingsNavScope = "store" | "account";

/** A top-level scope band: everything under `store` belongs to the open shop, `account` is the person. */
export interface SettingsNavBand {
  scope: SettingsNavScope;
  label: string;
  caption: string;
  icon: string;
  groups: SettingsNavGroup[];
}

/**
 * The bands of the settings menu, in their order. They have no entries here:
 * `settingsBandsOf` (service/sidebar.service.ts) makes those from the page files.
 */
export const SETTINGS_NAV_BANDS: readonly SettingsNavBand[] = [
  {
    scope: "store",
    label: "Store",
    caption: "This store's configuration",
    icon: "lucide--store",
    groups: [],
  },
  {
    scope: "account",
    label: "Account",
    caption: "Your personal settings, across all stores",
    icon: "lucide--user",
    groups: [],
  },
];
