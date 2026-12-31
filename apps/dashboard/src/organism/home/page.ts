import type { PageFile } from "../../page/page-file.ts";

export const page: PageFile = {
  address: "/dashboard",
  title: "Home",
  menu: { section: "", label: "Home", icon: "lucide--house", place: 1 },
  load: async () => (await import("./home.tsx")).Home,
};
