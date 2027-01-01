import type { PageFile } from "../../page/page-file.ts";

/** A page that keeps a filter in its address. */
export const page: PageFile = {
  address: "/dashboard/samples/first",
  title: "First page",
  load: async () => (await import("./first.ts")).First,
};
