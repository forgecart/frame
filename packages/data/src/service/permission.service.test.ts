import assert from "node:assert/strict";
import { test } from "node:test";

import {
  COVERS_ALL,
  filterByPermission,
  filterMenuItems,
  filterSettingsBands,
  has,
} from "./permission.service.ts";

interface Entry {
  label: string;
  route?: string;
  permission?: string;
  children?: Entry[];
}

const open: Entry = { label: "Open", route: "/open" };
const deploys: Entry = {
  label: "Deploys",
  route: "/deploys",
  permission: "deploy",
};
const staff: Entry = { label: "Staff", route: "/staff", permission: "staff" };

test("DFND-0119 entries that need a right stay for whoever has it, and for the owner, in their order", () => {
  const items = [deploys, open, staff];
  const kept = filterByPermission(items, ["staff", "deploy"]);
  assert.deepEqual(kept, items);
  assert.equal(kept[0], deploys);
  assert.deepEqual(filterByPermission(items, [COVERS_ALL]), items);
});

test("DFND-0120 an entry that needs no right stays, one whose right is missing goes", () => {
  assert.deepEqual(filterByPermission([open, deploys], ["staff"]), [open]);
  assert.deepEqual(filterByPermission([open, deploys], []), [open]);
});

test("DFND-0121 a group loses the rows whose right is missing, and goes when none is left and it has no page of its own", () => {
  const mixed: Entry = { label: "Mixed", children: [open, deploys, staff] };
  const closed: Entry = { label: "Closed", children: [deploys] };
  const withPage: Entry = { ...closed, label: "Page", route: "/page" };
  const outer: Entry = { label: "Outer", children: [closed, mixed] };
  const needing: Entry = { ...mixed, label: "Needing", permission: "deploy" };
  const items = [mixed, closed, withPage, outer, needing];

  const left = { ...mixed, children: [open, staff] };
  assert.deepEqual(filterMenuItems(items, ["staff"]), [
    left,
    { ...withPage, children: undefined },
    { ...outer, children: [left] },
  ]);
  // The menu that was given stays whole for the next one who asks.
  assert.deepEqual(mixed.children, [open, deploys, staff]);
});

test("DFND-0122 the owner sees every entry of the menu", () => {
  const items: Entry[] = [
    open,
    deploys,
    { label: "Group", permission: "group", children: [deploys, staff] },
  ];
  assert.deepEqual(filterMenuItems(items, [COVERS_ALL]), items);
});

test("DFND-0123 the right that covers all answers yes for each", () => {
  for (const permission of ["deploy", "staff", COVERS_ALL])
    assert.equal(has([COVERS_ALL], permission), true);
});

test("DFND-0124 a right that is not in the list is answered no", () => {
  assert.equal(has(["staff"], "deploy"), false);
  assert.equal(has(["staff"], COVERS_ALL), false);
  assert.equal(has([], "deploy"), false);
});

test("DFND-0125 a right in the list is answered yes", () => {
  assert.equal(has(["staff", "deploy"], "deploy"), true);
});

test("SETT-0006 an entry whose right the person does not hold is not in their menu, and the list of everybody stays as it is", () => {
  const general: Entry = { label: "General" };
  const design: Entry = { label: "Design", permission: "workspace.admin" };
  const bands = [
    { label: "Store", groups: [{ title: "", items: [general, design] }] },
    { label: "Account", groups: [{ title: "Access", items: [design] }] },
  ];
  const before = structuredClone(bands);

  assert.deepEqual(filterSettingsBands(bands, []), [
    { label: "Store", groups: [{ title: "", items: [general] }] },
    { label: "Account", groups: [] },
  ]);
  assert.deepEqual(filterSettingsBands(bands, [COVERS_ALL]), before);
  assert.deepEqual(bands, before);
});
