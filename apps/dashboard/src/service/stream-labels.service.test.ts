import assert from "node:assert/strict";
import { test } from "node:test";

import { page as home } from "../organism/home/page.ts";
import type { PageFile } from "../page/page-file.ts";
import type { StreamPageTurn } from "../type/stream/stream.types.ts";
import { openPageOf } from "./open-page.service.ts";
import { menuOf } from "./sidebar.service.ts";
import { streamLabels } from "./stream-labels.service.ts";

const SETTINGS = "/dashboard/settings";

function pageAt(
  address: string,
  title: string,
  more: Partial<PageFile> = {},
): PageFile {
  return {
    address,
    title,
    load: () => Promise.reject(new Error("no page is opened here")),
    ...more,
  };
}

function rowOf(label: string) {
  return { section: "", label, icon: "lucide--box", place: 2 };
}

function turnAt(
  url: string,
  title: string | null,
  host: string | null = null,
): StreamPageTurn {
  return {
    kind: "page",
    id: "stream.1",
    url,
    draw: 0,
    title,
    trail: null,
    height: null,
    family: null,
    host,
  };
}

test("DFRM-0039 an opened page is called by its own title, else by its row in the menu, else by its page file, else Page", () => {
  const pages = [
    home,
    pageAt("/dashboard/orders", "All orders", { menu: rowOf("Orders") }),
    pageAt("/dashboard/reports", "Reports"),
  ];
  const { nameOf } = streamLabels(pages, menuOf(pages, []));
  assert.equal(nameOf(turnAt("/dashboard/orders/7", "Order 7")), "Order 7");
  assert.equal(nameOf(turnAt("/dashboard/orders/7", null)), "Orders");
  assert.equal(nameOf(turnAt("/dashboard/orders/7", "")), "Orders");
  assert.equal(nameOf(turnAt("/dashboard/reports?page=2", null)), "Reports");
  assert.equal(nameOf(turnAt("/dashboard/nobody", null)), "Page");
});

test("a page inside another one is named before the page around it", () => {
  const pages = [
    home,
    pageAt(SETTINGS, "Settings", {
      menu: rowOf("Settings"),
      panes: "settings",
    }),
    pageAt(`${SETTINGS}/general`, "General", { under: "settings" }),
    pageAt(`${SETTINGS}/domains`, "Your domains", {
      menu: rowOf("Domains"),
      under: "settings",
    }),
  ];
  const { namesOf } = streamLabels(pages, menuOf(pages, []));
  /** The names while this page of the settings is in view. */
  function namesIn(pane: string, title: string | null) {
    const turn = turnAt(`${SETTINGS}/${pane}`, title, SETTINGS);
    return namesOf(openPageOf(turn, "/dashboard"));
  }
  assert.deepEqual(namesIn("general", "Settings"), ["General", "Settings"]);
  assert.deepEqual(namesIn("general", null), ["General"]);
  assert.deepEqual(namesIn("general", "General"), ["General"]);
  assert.deepEqual(namesIn("domains", null), ["Domains"]);

  assert.deepEqual(namesOf(openPageOf(null, "/dashboard")), ["Home"]);
  assert.deepEqual(namesOf(openPageOf(null, "/dashboard/nobody")), []);
});

test("an opened page with a title of its own has that name alone", () => {
  const pages = [
    home,
    pageAt("/dashboard/orders", "All orders", { menu: rowOf("Orders") }),
  ];
  const { namesOf } = streamLabels(pages, menuOf(pages, []));
  const turn = turnAt("/dashboard/orders/7", "Order 7");
  assert.deepEqual(namesOf(openPageOf(turn, "/dashboard")), ["Order 7"]);
});
