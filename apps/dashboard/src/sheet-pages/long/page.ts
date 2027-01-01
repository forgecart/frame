import type { PageFile } from "../../page/page-file.ts";

/** A page that is higher than any window, with buttons in its head. */
export const page: PageFile = {
  address: "/dashboard/samples/long",
  title: "Long page",
  load: async () => (await import("./long.ts")).Long,
};
