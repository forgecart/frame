import type { PageFile } from "../../page/page-file.ts";

/** One of several pages that share their data, so one of them alone is drawn at a time. */
export const page: PageFile = {
  address: "/dashboard/samples/goods/:name",
  title: "Goods",
  family: "goods-sample",
  load: async () => (await import("./goods.ts")).Goods,
};
