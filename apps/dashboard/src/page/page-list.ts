import type { PageFile } from "./page-file.ts";

/** `/dashboard/orders/:id` and `/dashboard/orders/:code` are one address: the same pages would open there. */
function shapeOf(address: string): string {
  return address.replace(/\/:[^/]+/g, "/:");
}

/**
 * The pages that were found, by the path of their file as seen from this folder.
 * Two of them with one address stop the build, because nobody could say which one opens.
 */
export function pageListOf(
  found: Readonly<Record<string, PageFile>>,
): readonly PageFile[] {
  const files = new Map<string, string>();
  for (const [path, { address }] of Object.entries(found)) {
    const file = path.replace(/^\.\.\//, "src/");
    const shape = shapeOf(address);
    const other = files.get(shape);
    if (other !== undefined) {
      throw new Error(
        `Two pages have the address ${address}: ${other} and ${file}. Give one of them another address.`,
      );
    }
    files.set(shape, file);
  }
  return Object.values(found);
}
