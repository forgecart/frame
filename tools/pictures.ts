// Takes a picture of every state on the sheet, in the light and the dark look, on a desktop and a phone, and a whole page on a tablet too.
//
//   pnpm pictures [part ...]                     into the folder `pictures`, which git ignores
//   pnpm pictures [part ...] --compare <folder>  and puts each beside the one of the same name there:
//                                                `pictures/compared` has a table and a picture of each pair
//   pnpm pictures [part ...] --keep              as the expected ones of the browser tests; one that looks the same stays as it is
//
// With names of parts it takes those alone. With --compare it ends with status 1 when a picture is different or missing.
// A picture shows its part with a little of the page around it. What lies over a page or is one has the whole window.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { chromium } from "@playwright/test";

import { browserAddress } from "./browser.mjs";
import {
  comparePictures,
  cutPictures,
  pairPictures,
  readPictures,
  statusOf,
  tableOf,
  takePictures,
  uncutPictures,
  writePictures,
} from "./picture.ts";
import { startApp } from "./start-app.ts";

const root = join(import.meta.dirname, "..");
const folder = join(root, "pictures");
const kept = join(root, "packages/ui/browser/pictures");

const { values, positionals: parts } = parseArgs({
  allowPositionals: true,
  options: { compare: { type: "string" }, keep: { type: "boolean" } },
});
// Read first: the folder may be the one that is written anew below.
const earlier =
  values.compare === undefined
    ? undefined
    : readPictures(resolve(process.env.INIT_CWD ?? ".", values.compare), parts);

const app = await startApp("dashboard", { FRAME_PARTS_SHEET: "1" });
const container = await browserAddress();
const browser =
  container === undefined
    ? await chromium.launch()
    : await chromium.connect(container, { exposeNetwork: "<loopback>" });
const taken = await takePictures(browser, app.address, parts);
await browser.close();

let status = 0;
if (values.keep) {
  mkdirSync(kept, { recursive: true });
  const before = readPictures(kept, parts);
  // Another computer may draw a shade another way: a change has only the pictures in it that look different.
  const stays = new Set(
    comparePictures(before, taken)
      .filter(({ result }) => result === "same")
      .map(({ name }) => name),
  );
  for (const name of uncutPictures(before, taken)) stays.delete(name);
  for (const name of before.keys())
    if (!taken.has(name)) rmSync(join(kept, `${name}.png`));
  const anew = new Map([...taken].filter(([name]) => !stays.has(name)));
  writePictures(kept, cutPictures(anew));
  console.log(
    `${taken.size} pictures kept in packages/ui/browser/pictures, ${anew.size} of them anew.`,
  );
} else {
  rmSync(folder, { recursive: true, force: true });
  writePictures(folder, cutPictures(taken));
  console.log(`${taken.size} pictures in the folder pictures.`);
}
if (earlier !== undefined) {
  const compared = comparePictures(earlier, taken);
  const table = tableOf(compared);
  writePictures(join(folder, "compared"), pairPictures(earlier, taken));
  writeFileSync(join(folder, "compared/table.tsv"), table);
  console.log(table);
  status = statusOf(compared);
}
// The container and the server go with this program.
process.exit(status);
