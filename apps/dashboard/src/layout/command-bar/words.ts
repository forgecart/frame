import { english } from "@frame/ui/words/words.ts";

export const words = english({
  navigation: "Navigation",
  menu: "Menu",
  website: "See your website",
  notConnected: "it is not connected yet",
  opensPublished: "opens the published site in a new tab",
  opensPreview:
    "nothing is published yet, so this opens the preview in a new tab",
  publish: "Publish",
  building: "Building…",
  deploying: "Deploying…",
  publishing: "Publishing your storefront…",
  published: "Storefront published",
  publishedAt: (address: string) => `Storefront published — ${address}`,
  publishFailed: "Publish failed",
});
