import { filterMenuItems } from "@frame/data/service/permission.service.ts";

import type { PageFile, PageMenu } from "../page/page-file.ts";
import {
  SETTINGS_NAV_BANDS,
  type SettingsNavBand,
  type SettingsNavItem,
} from "../type/settings.types.ts";
import type { MenuItem, MenuSection } from "../type/sidebar.types.ts";

/** A page that has a row in the menu. */
type PageWithRow = PageFile & { readonly menu: PageMenu };

/**
 * The menu of a person with these rights, made from the page files alone: the
 * sections with their rows, and the rows of a group below its own. The rights
 * are asked last, so what stays stands in the same order for everybody, and a
 * section of which nothing is left goes.
 */
export function menuOf(
  pages: readonly PageFile[],
  rights: readonly string[],
): MenuSection[] {
  return sectionsOf(pages.filter(hasRow).toSorted(byPlace))
    .map(({ label, items }) => ({
      label,
      items: filterMenuItems(items, rights),
    }))
    .filter(({ items }) => items.length > 0);
}

/**
 * The whole menu of the settings, made from the files of their pages: the bands
 * with their entries. Nobody's rights are asked here, `filterSettingsBands` of
 * the permission service does so. A band that no page names is not there.
 */
export function settingsBandsOf(pages: readonly PageFile[]): SettingsNavBand[] {
  const rows = pages.filter(isInSettings).toSorted(byPlace);
  for (const { address, menu } of rows) {
    if (!SETTINGS_NAV_BANDS.some(({ scope }) => scope === menu.section))
      throw new Error(
        `The page ${address} names the section "${menu.section}". A page of the settings stands in "store" or "account".`,
      );
  }
  return SETTINGS_NAV_BANDS.flatMap((band) => {
    const items = rows
      .filter(({ menu }) => menu.section === band.scope)
      .map(settingsItemOf);
    return items.length === 0
      ? []
      : [{ ...band, groups: [{ title: "", items }] }];
  });
}

function isInSettings(page: PageFile): page is PageWithRow {
  return page.menu !== undefined && page.under === "settings";
}

/** The entry of a page, without a key for what the page does not say. */
function settingsItemOf({
  address,
  menu,
  needs,
}: PageWithRow): SettingsNavItem {
  return {
    label: menu.label,
    icon: menu.icon,
    link: address,
    ...(needs === undefined ? {} : { permission: needs }),
  };
}

/** A page inside another one has its row in the menu of that page, not in this one. */
function hasRow(page: PageFile): page is PageWithRow {
  return page.menu !== undefined && page.under === undefined;
}

/** The whole menu, from rows that stand in their order. */
function sectionsOf(rows: readonly PageWithRow[]): MenuSection[] {
  // The menu has two levels: only a row that names no other one can have rows below it.
  const heads = new Set(
    rows
      .filter(({ menu }) => menu.below === undefined)
      .map(({ address }) => address),
  );
  const standing = rows.filter(
    ({ menu }) => menu.below === undefined || !heads.has(menu.below),
  );
  return [...new Set(standing.map(({ menu }) => menu.section))]
    .map((label) => {
      const own = standing.filter(({ menu }) => menu.section === label);
      return { label, place: own[0].menu.place, own };
    })
    .toSorted(bySection)
    .map(({ label, own }) => ({
      label,
      items: own.map((row) => {
        const below = heads.has(row.address)
          ? rows.filter(({ menu }) => menu.below === row.address)
          : [];
        return itemOf(
          row,
          below.map((child) => itemOf(child)),
        );
      }),
    }));
}

/** The row of a page, without a key for what the page does not say. */
function itemOf(
  { address, menu, needs }: PageWithRow,
  children: MenuItem[] = [],
): MenuItem {
  return {
    label: menu.label,
    icon: menu.icon,
    route: address,
    ...(needs === undefined ? {} : { permission: needs }),
    ...(children.length === 0 ? {} : { children }),
  };
}

function byPlace({ menu: a }: PageWithRow, { menu: b }: PageWithRow): number {
  return a.place - b.place || compareText(a.label, b.label);
}

/** The section without a heading is the first, whatever the places of its rows. */
function bySection(
  a: { label: string; place: number },
  b: { label: string; place: number },
): number {
  if (a.label === "" || b.label === "") return compareText(a.label, b.label);
  return a.place - b.place || compareText(a.label, b.label);
}

/** Not by the rules of a language: the server and the browser may speak different ones, and both draw the same menu. */
function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
