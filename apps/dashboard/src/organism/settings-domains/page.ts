import type { PageFile } from "../../page/page-file.ts";

export const page: PageFile = {
  address: "/dashboard/settings/domains",
  title: "Domains",
  under: "settings",
  needs: "channel.domain.read",
  menu: {
    section: "store",
    label: "Domains",
    icon: "lucide--globe",
    place: 110,
  },
  load: async () => (await import("./settings-domains.tsx")).SettingsDomains,
};
