import type { PageFile } from "../../page/page-file.ts";

/** A page whose code is long on its way. */
export const page: PageFile = {
  address: "/dashboard/samples/third",
  title: "Third page",
  async load() {
    await new Promise((done) => setTimeout(done, 800));
    return (await import("./third.ts")).Third;
  },
};
