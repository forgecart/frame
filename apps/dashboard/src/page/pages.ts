import type { PageFile } from "./page-file.ts";
import { pageListOf } from "./page-list.ts";

/**
 * Every page of the dashboard. A page is found by its own file, so there is no list to add it to.
 * Only the builder of Next.js knows `import.meta.glob`: whatever is tested without it takes the list as a value.
 */
export const pages = pageListOf(
  import.meta.glob<PageFile>(
    ["../organism/*/page.ts", "../custom/**/page.ts"],
    {
      eager: true,
      import: "page",
    },
  ),
);
