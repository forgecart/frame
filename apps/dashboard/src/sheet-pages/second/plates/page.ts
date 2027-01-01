import type { PageFile } from "../../../page/page-file.ts";

export const page: PageFile = {
  address: "/dashboard/samples/second/plates",
  title: "Plates",
  under: "second-sample",
  load: async () => (await import("./plates.ts")).Plates,
};
