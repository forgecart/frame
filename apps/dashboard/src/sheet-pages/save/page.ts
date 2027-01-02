import type { PageFile } from "../../page/page-file.ts";

/** A page whose save can fail without anybody taking the failure. */
export const page: PageFile = {
  address: "/dashboard/samples/save",
  title: "Save",
  load: async () => (await import("./save.ts")).Save,
};
