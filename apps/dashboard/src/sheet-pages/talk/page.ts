import type { PageFile } from "../../page/page-file.ts";

/** A page that puts lines of a conversation into the column. */
export const page: PageFile = {
  address: "/dashboard/samples/talk",
  title: "Talk",
  load: async () => (await import("./talk.ts")).Talk,
};
