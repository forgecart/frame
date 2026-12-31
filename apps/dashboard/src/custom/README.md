# Your own pages

This folder is yours: no later release of Frame changes it.

A page is a folder with two files. The dashboard finds it by itself, so there is no list to add it to.

`reports/reports.tsx` draws it:

```tsx
export function Reports() {
  return <h1>Reports</h1>;
}
```

`reports/page.ts` says where it stands:

```ts
import type { PageFile } from "../../page/page-file.ts";

export const page: PageFile = {
  address: "/dashboard/reports",
  title: "Reports",
  load: async () => (await import("./reports.tsx")).Reports,
};
```

The address begins with `/dashboard`, and no other page may have it: two pages with one address stop the build, and it names both. What else a page can say of itself stands in `src/page/page-file.ts`.
