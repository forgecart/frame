import { english } from "@frame/ui/words/words.ts";

export const words = english({
  title: "Domains",
  notDone: "That didn't go through",
  connectTitle: "Connect your domain",
  address: "Web address",
  addressHint: "shop.example.com",
  use: "Where it leads",
  connect: "Connect",
  connecting: "Connecting…",
  noAddress: "A valid web address is required",
  disconnect: "Disconnect",
  disconnecting: "Disconnecting…",
  disconnectTitle: (name: string) => `Disconnect ${name}?`,
  disconnectMessage: "It stops working at once. You can add it again.",
  connected: "Connected domains",
  emptyTitle: "No domains connected yet",
  emptyDescription:
    "A connected domain appears here with its status and its controls.",
  failedTitle: "Couldn't load your domains",
  failedDescription: "Check your connection, then try again.",
  dashboard: "Dashboard",
  storefront: "Storefront",
  waiting: "Waiting for your entry",
  elsewhere: "Leads somewhere else",
  certifying: "Getting its certificate",
  live: "Live",
  taken: "Used by another store",
  makeEntries:
    "Make these entries where you bought the domain. It can take some time until they arrive.",
  entryName: (type: string) => `Name of the ${type} entry`,
  entryValue: (type: string) => `Value of the ${type} entry`,
  copyName: "Copy the name",
  copyValue: "Copy the value",
  copied: "Copied",
  keepEntry:
    "Leave the TXT entry where it is. Without it this address stops working.",
});
