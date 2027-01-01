import type {
  SettingsFrameBand,
  SettingsFrameRow,
} from "../type/settings-frame.types.ts";
import type {
  SettingsNavBand,
  SettingsNavItem,
} from "../type/settings.types.ts";

/** Where the dashboard has its settings: the address of each of their pages begins with it. */
export const SETTINGS_PATH = "/dashboard/settings";

/**
 * The Settings menu as the frame draws it: the bands, their groups and their
 * order exactly as the menu holds them.
 */
export function settingsFrameBands(
  bands: readonly SettingsNavBand[],
): readonly SettingsFrameBand[] {
  return bands.map((band) => ({
    scope: band.scope,
    label: band.label,
    caption: band.caption,
    icon: band.icon,
    groups: band.groups.map((group) => ({
      title: group.title,
      rows: group.items.map((item) => rowOf(item, band.label)),
    })),
  }));
}

/**
 * The row the page at `url` belongs to: the row whose link heads the page's
 * path in whole segments, the longest such link when two do — so a page under
 * a row (a sales channel's journal under Sales channels) keeps it open. `null`
 * on the bare frame. Read it off the address of the page the frame is drawn
 * for — its own turn's — never off the browser's, which is that of one turn
 * alone.
 */
export function openSettingsRow(
  url: string,
  bands: readonly SettingsFrameBand[],
): SettingsFrameRow | null {
  const path = pathOf(url);
  return rowsOf(bands).reduce<SettingsFrameRow | null>((best, row) => {
    if (!heads(row.url, path)) return best;
    return best === null || row.url.length > best.url.length ? row : best;
  }, null);
}

/**
 * The row the compact menu puts the focus on as it opens: the open row, else —
 * on a page no row heads — the menu's first; none while the menu has no rows.
 */
export function settingsMenuFocusRow(
  bands: readonly SettingsFrameBand[],
  open: SettingsFrameRow | null,
): SettingsFrameRow | null {
  return open ?? rowsOf(bands).at(0) ?? null;
}

/**
 * The nearest ancestor that scrolls its content on the block axis — the box a
 * sticky child sticks in, and so the one whose height bounds it.
 */
export function blockScrollerOf(element: HTMLElement): HTMLElement | null {
  for (
    let node = element.parentElement;
    node !== null;
    node = node.parentElement
  ) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "auto" || overflow === "scroll") return node;
  }
  return null;
}

function rowsOf(
  bands: readonly SettingsFrameBand[],
): readonly SettingsFrameRow[] {
  return bands.flatMap((band) => band.groups.flatMap((group) => group.rows));
}

function rowOf(item: SettingsNavItem, band: string): SettingsFrameRow {
  return {
    id: idOf(item.link),
    label: item.label,
    icon: item.icon,
    url: item.link,
    band,
  };
}

/**
 * A row's name: its path under Settings, segments joined (`sales-channels`) —
 * else, for a link out of Settings, its whole path's (`dashboard-plugins`).
 */
function idOf(url: string): string {
  const path = heads(SETTINGS_PATH, url)
    ? url.slice(SETTINGS_PATH.length)
    : url;
  return path
    .split("/")
    .filter((segment) => segment.length > 0)
    .join("-");
}

/** The address's path — its query and fragment aside. */
function pathOf(url: string): string {
  return url.split(/[?#]/, 1)[0];
}

/** Whether `prefix` heads `path` in whole segments. */
function heads(prefix: string, path: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}
