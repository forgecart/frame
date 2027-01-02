# Your own pages

This folder is yours: no later release of Frame changes it.

A page is a folder with a file `page.tsx`. The name of the folder is its address; `(custom)` is no part of it, because it stands in round brackets.

`about/page.tsx` opens at `/about`:

```tsx
export default function About() {
  return <h1>About us</h1>;
}
```

The page has the storefront's own frame around it, its `<main>` and its `<footer>`, so it brings neither of them.

No page may have the address of one of ours: two pages with one address stop the build, and it names both. Only at `/` it is different: the build says nothing, and our page is shown, never yours. To change the first page, change `apps/storefront/src/app/page.tsx`.

A page asks the ForgeCart engine through `src/server`, or the key would reach a browser.
