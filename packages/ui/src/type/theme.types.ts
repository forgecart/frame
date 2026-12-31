/** The families a person finds the themes in. */
export type ThemeFamily = "house" | "light" | "dark" | "glass" | "retro";

export interface ThemeFamilyOption {
  readonly id: ThemeFamily;
  readonly label: string;
}

/** In the order the picker shows them. */
export const THEME_FAMILIES: readonly ThemeFamilyOption[] = [
  { id: "house", label: "ForgeCart" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "glass", label: "Glass" },
  { id: "retro", label: "Hacker and pixel" },
];

/**
 * A theme of the dashboard. How it looks stands in a file of its own,
 * `styles/theme/<id>.css`; whether it is light or dark is said here, once, and
 * everything that asks reads it from here.
 */
export interface ThemeOption {
  readonly id: string;
  readonly label: string;
  readonly family: ThemeFamily;
  /** `auto` is System's: light or dark as the machine is. */
  readonly mode: "light" | "dark" | "auto";
}

/** The machine's own choice between the two themes the house has for it. */
export const SYSTEM_THEME = "system";
export const SYSTEM_LIGHT_THEME = "forgecart";
export const SYSTEM_DARK_THEME = "forgecart-dark";

/** Every theme there is, in the order the picker shows them within a family. */
export const THEMES: readonly ThemeOption[] = [
  { id: SYSTEM_LIGHT_THEME, label: "Frosted", family: "house", mode: "light" },
  { id: SYSTEM_DARK_THEME, label: "Obsidian", family: "house", mode: "dark" },
  { id: SYSTEM_THEME, label: "System", family: "house", mode: "auto" },
];

/** The themes that are dark. */
export const DARK_THEMES: readonly string[] = THEMES.filter(
  (theme) => theme.mode === "dark",
).map((theme) => theme.id);

/** Corner radius — the one structural knob a merchant can tune. */
export type RadiusStyle = "sharp" | "default" | "rounded";

export interface RadiusOption {
  readonly id: RadiusStyle;
  readonly label: string;
  readonly icon: string;
}

export const RADIUS_OPTIONS: readonly RadiusOption[] = [
  { id: "sharp", label: "Sharp", icon: "lucide--square" },
  { id: "default", label: "Default", icon: "lucide--squircle" },
  { id: "rounded", label: "Rounded", icon: "lucide--circle" },
];

/** Border width — the second structural knob. */
export type BorderStyle = "none" | "thin" | "thick";

export interface BorderOption {
  readonly id: BorderStyle;
  readonly label: string;
  readonly icon: string;
}

export const BORDER_OPTIONS: readonly BorderOption[] = [
  { id: "none", label: "None", icon: "lucide--square-dashed" },
  { id: "thin", label: "Thin", icon: "lucide--square" },
  { id: "thick", label: "Thick", icon: "lucide--frame" },
];

/** Glass intensity — how frosted/translucent the chrome and cards are. */
export type GlassStyle = "off" | "frosted" | "heavy";

export interface GlassOption {
  readonly id: GlassStyle;
  readonly label: string;
  readonly icon: string;
}

export const GLASS_OPTIONS: readonly GlassOption[] = [
  { id: "off", label: "Off", icon: "lucide--square" },
  { id: "frosted", label: "Frosted", icon: "lucide--droplet" },
  { id: "heavy", label: "Heavy", icon: "lucide--droplets" },
];
