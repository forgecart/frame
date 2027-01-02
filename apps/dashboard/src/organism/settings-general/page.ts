import type { PageFile } from "../../page/page-file.ts";

export const page: PageFile = {
  address: "/dashboard/settings/general",
  title: "General",
  under: "settings",
  menu: {
    section: "store",
    label: "General",
    icon: "lucide--store",
    place: 10,
  },
  load: async () => (await import("./settings-general.tsx")).SettingsGeneral,
};
