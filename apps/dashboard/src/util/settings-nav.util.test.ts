import assert from "node:assert/strict";
import { test } from "node:test";

import type { SettingsNavBand } from "../type/settings.types.ts";
import {
  openSettingsRow,
  settingsFrameBands,
  settingsMenuFocusRow,
} from "./settings-nav.util.ts";

const itemAt = (label: string, path: string) => ({
  label,
  icon: "lucide--box",
  link: `/dashboard/settings/${path}`,
});

const menu: SettingsNavBand[] = [
  {
    scope: "store",
    label: "Store",
    caption: "",
    icon: "lucide--store",
    groups: [
      {
        title: "",
        items: [
          itemAt("Domains", "domains"),
          itemAt("General", "general"),
          itemAt("Sales channels", "sales-channels"),
          itemAt("Journal", "sales-channels/journal"),
        ],
      },
    ],
  },
];

test("SETT-0012 the open entry is the one whose address begins the page's address in whole parts, the longest of two", () => {
  const bands = settingsFrameBands(menu);
  const openAt = (path: string) =>
    openSettingsRow(`/dashboard/settings${path}`, bands);

  for (const [path, id] of [
    ["/general?from=mail", "general"],
    ["/general#top", "general"],
    ["/sales-channels/7", "sales-channels"],
    ["/sales-channels/journal/7", "sales-channels-journal"],
  ]) {
    assert.equal(openAt(path)?.id, id, path);
    // The keyboard goes to the open entry.
    assert.equal(settingsMenuFocusRow(bands, openAt(path))?.id, id, path);
  }
  for (const path of ["/general-x", ""]) {
    assert.equal(openAt(path), null, path);
    assert.equal(settingsMenuFocusRow(bands, openAt(path))?.id, "domains");
  }
  assert.equal(settingsMenuFocusRow([], null), null);
});
