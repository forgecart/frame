"use client";

import { settingsBandsOf } from "../service/sidebar.service.ts";
import type { PageFile } from "./page-file.ts";
import { pageListOf } from "./page-list.ts";

// Only the builder of Next.js knows `import.meta.glob`: whatever is tested without it takes the list as a value.
const found = import.meta.glob<PageFile>(
  ["../organism/*/page.ts", "../custom/**/page.ts"],
  { eager: true, import: "page" },
);
const sheetPages = import.meta.glob<PageFile>("../sheet-pages/**/page.ts", {
  eager: true,
  import: "page",
});

/**
 * Every page of the dashboard. A page is found by its own file, so there is no list to add it to.
 * The list belongs to the browser's side: read by a component of the server, the code of ALL pages
 * would come with the first load of each.
 */
const pages = pageListOf(found);
let allPages: readonly PageFile[] | undefined;

/** The whole menu of the settings. A page that names a band which does not exist stops the build here. */
export const settingsBands = settingsBandsOf(pages);

/**
 * The pages that this dashboard has. With `withSheetPages` also the sample pages,
 * which no shop's dashboard has: they are there when the server was started with `FRAME_PARTS_SHEET=1`.
 */
export function pagesOf(withSheetPages: boolean): readonly PageFile[] {
  if (!withSheetPages) return pages;
  allPages ??= pageListOf({ ...found, ...sheetPages });
  return allPages;
}
