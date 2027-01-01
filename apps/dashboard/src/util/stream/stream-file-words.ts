import { capitalized } from "../list-noun.util.ts";
import { storefrontPageName } from "../storefront-page-name.util.ts";
import { joinWords, splitWords } from "./stream-name-words.ts";

/** The files that hold how a page looks, and the ones that hold a part of it. */
const STYLES: ReadonlySet<string> = new Set(["css", "scss"]);
const PARTS: ReadonlySet<string> = new Set([
  "tsx",
  "jsx",
  "ts",
  "js",
  "mjs",
  "mdx",
]);

/** A folder that is no part of its page's address: a group, a slot, the language. */
const NOT_IN_ADDRESS = /^(?:\(.*\)|@.*|\[locale\])$/;

/**
 * A file of the shop's project in everyday words, never a path: a page by its name, a style sheet as
 * the styles, any other part by its own name in words. A file of the dashboard says that it belongs
 * there and always has words; any other file that is none of the three has `null`.
 */
export function fileInWords(path: unknown): string | null {
  if (typeof path !== "string") return null;
  const folders = path.split("/").filter((part) => part !== "" && part !== ".");
  const file = folders.pop() ?? "";
  if (folders[0] === "apps" && folders[1] === "dashboard") {
    const words =
      dashboardPageInWords(folders.slice(2), file) ??
      (partName(file) === "page" ? null : stylesOrPartInWords(folders, file));
    return `${words ?? "a file"} of your dashboard`;
  }
  if (partName(file) === "page") return sitePageInWords(folders);
  return stylesOrPartInWords(folders, file);
}

/** The name and the ending of a file, or `null` where it lacks one of them. */
function nameAndEnding(file: string): { name: string; ending: string } | null {
  const dot = file.lastIndexOf(".");
  if (dot < 1) return null;
  return { name: file.slice(0, dot), ending: file.slice(dot + 1) };
}

/** The name of a file that holds a part, without its ending; `null` for any other file. */
function partName(file: string): string | null {
  const read = nameAndEnding(file);
  return read !== null && PARTS.has(read.ending) ? read.name : null;
}

function stylesOrPartInWords(
  folders: readonly string[],
  file: string,
): string | null {
  if (STYLES.has(nameAndEnding(file)?.ending ?? "")) return "the styles";
  const name = partName(file);
  if (name === null) return null;
  const words = splitWords(name === "index" ? (folders.at(-1) ?? "") : name);
  return words.length === 0 ? null : `the ${joinWords(words)}`;
}

/** The page a folder of the site's `app` draws: its address is the folders below that one. */
function sitePageInWords(folders: readonly string[]): string {
  const root = folders.findIndex(
    (folder, at) => folder === "app" && folders[at - 1] === "src",
  );
  const from = root === -1 ? folders.lastIndexOf("app") : root;
  const address = folders
    .slice(from + 1)
    .filter((folder) => !NOT_IN_ADDRESS.test(folder));
  const name = storefrontPageName(`/${address.join("/")}`);
  if (name.endsWith(" page")) return `the ${name}`;
  if (!name.endsWith(" pages")) return `the ${name} page`;
  const many = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  return many.startsWith("your ") ? many : `the ${many}`;
}

/**
 * The page of the dashboard that a file stands for, by the name of its folder: its `page` file, where
 * the list of the pages looks for one, or the file that draws it. `null` for any other file.
 * The folders are those below the dashboard's own.
 */
function dashboardPageInWords(
  folders: readonly string[],
  file: string,
): string | null {
  const [src, kind, ...below] = folders;
  const folder = below.at(-1);
  if (src !== "src" || folder === undefined) return null;
  if (kind !== "organism" && kind !== "custom") return null;
  const direct = below.length === 1;
  const name = partName(file);
  const isPage =
    (name === "page" && (direct || kind === "custom")) ||
    (name === folder && direct);
  const words = splitWords(folder);
  if (!isPage || words.length === 0) return null;
  return `the page ${capitalized(joinWords(words))}`;
}
