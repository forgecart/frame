// Writes the list of the dashboard's pages, which the factory's screen Design
// shows as links: {"pages":[{"path":"/dashboard","title":"Home"}, ...]}.
//
// Nobody keeps this list: each page says its address and its title in its own
// page.ts, and the dashboard finds them in the same two places
// (apps/dashboard/src/page/pages.ts). Left out are a page whose address has a
// part that changes, because no link can name it, and one that only leads to
// another page.
import { globSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const src = join(import.meta.dirname, "../../apps/dashboard/src");
const files = globSync(["organism/*/page.ts", "custom/**/page.ts"], {
  cwd: src,
});

const pages = [];
for (const file of files) {
  const { page } = await import(pathToFileURL(join(src, file)).href);
  if (page.opens !== undefined || page.address.includes("/:")) continue;
  pages.push({ path: page.address, title: page.title });
}
pages.sort((a, b) => (a.path < b.path ? -1 : 1));

process.stdout.write(`${JSON.stringify({ pages })}\n`);
