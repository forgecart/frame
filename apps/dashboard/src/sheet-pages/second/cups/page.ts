import type { PageFile } from "../../../page/page-file.ts";

export const page: PageFile = {
  address: "/dashboard/samples/second/cups",
  title: "Cups",
  under: "second-sample",
  load: async () => (await import("./cups.ts")).Cups,
};
