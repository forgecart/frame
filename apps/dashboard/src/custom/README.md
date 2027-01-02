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
  menu: { section: "", label: "Reports", icon: "lucide--chart-line", place: 2 },
  load: async () => (await import("./reports.tsx")).Reports,
};
```

`menu` is its row in the menu; a page without `menu` is opened from another page.

The address begins with `/dashboard`, and no other page may have it: two pages with one address stop the build, and it names both. What else a page can say of itself stands in `src/page/page-file.ts`.

## Its own address

Several pages can be open at a time, one below the other, and the browser shows the address of one of them. So a page asks `useTurn()` for its address, never the browser or Next.js:

```tsx
import { useTurn } from "../../util/stream/stream-turn-context.ts";

export function Reports() {
  const turn = useTurn();
  return (
    <button type="button" onClick={() => turn?.go("?year=2026")}>
      {turn?.query.year ?? "All years"}
    </button>
  );
}
```

`go` with another query keeps the page as it is, and Back takes the query away again. `go` with another path opens that page below this one. A link is a plain `<a href="/dashboard/reports">` with the whole path.
