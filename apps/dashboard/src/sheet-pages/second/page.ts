import type { PageFile } from "../../page/page-file.ts";

/** A page with two pages of its own in it. */
export const page: PageFile = {
  address: "/dashboard/samples/second",
  title: "Second page",
  panes: "second-sample",
  load: async () => (await import("./second.ts")).Second,
};
