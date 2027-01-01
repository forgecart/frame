import { english } from "@frame/ui/words/words.ts";

export const words = english({
  settings: "Settings",
  help: "Help",
  opensNewTab: "(opens in a new tab)",
  layout: "Layout",
  theme: "Theme",
  myProfile: "My profile",
  signOut: "Sign out",
  settingsAndHelp: "Settings and help",
  signedInAs: (address: string) => `Signed in as ${address}`,
});
