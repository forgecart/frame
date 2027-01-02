import type { PageFile } from "../../page/page-file.ts";

/** The frame around every page of the settings. All of them share its data, so one of them alone is drawn at a time. */
export const page: PageFile = {
  address: "/dashboard/settings",
  title: "Settings",
  panes: "settings",
  family: "settings",
  opens: "/dashboard/settings/general",
  load: async () => (await import("./settings.tsx")).Settings,
};
