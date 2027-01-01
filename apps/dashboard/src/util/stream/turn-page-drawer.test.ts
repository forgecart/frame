import assert from "node:assert/strict";
import { test } from "node:test";

import type { PageComponent, PageFile } from "../../page/page-file.ts";
import { createStreamTurnOutlet } from "../../service/stream-turn-outlet.service.ts";
import { TurnPageDrawer } from "./turn-page-drawer.ts";

/** Lets everything that waits for a promise go on. */
const settle = () => new Promise((done) => setTimeout(done));

/** A page whose code comes, or does not, when the test says so. */
function pageAt(address: string, more: Partial<PageFile> = {}) {
  const component: PageComponent = () => null;
  const waiting: { come(): void; fail(): void }[] = [];
  const page: PageFile = {
    address,
    title: address,
    load: () =>
      new Promise((done, failed) => {
        waiting.push({
          come: () => done(component),
          fail: () => failed(new Error(`${address} did not come`)),
        });
      }),
    ...more,
  };
  return {
    page,
    component,
    /** How many times the code was asked for. */
    asked: () => waiting.length,
    async come() {
      waiting.at(-1)?.come();
      await settle();
    },
    async fail() {
      waiting.at(-1)?.fail();
      await settle();
    },
  };
}

function drawing() {
  const orders = pageAt("/dashboard/orders");
  const settings = pageAt("/dashboard/settings", { panes: "settings" });
  const shop = pageAt("/dashboard/settings/shop", { under: "settings" });
  const team = pageAt("/dashboard/settings/team", { under: "settings" });
  const told: string[] = [];
  let drawn: readonly (PageComponent | null)[] = [];
  const drawer = new TurnPageDrawer(
    createStreamTurnOutlet([orders.page, settings.page, shop.page, team.page]),
    {
      clear() {
        drawn = [];
        told.push("clear");
      },
      drawn({ component, pane, recognised }) {
        drawn = [component, pane];
        told.push(`drawn ${recognised.url}`);
      },
      moved({ component, pane, recognised }) {
        drawn = [component, pane];
        told.push(`moved ${recognised.url}`);
      },
      failed: () => told.push("failed"),
    },
  );
  return { orders, settings, shop, team, told, drawer, drawn: () => drawn };
}

test("another query keeps the page and asks for no code", async () => {
  const { drawer, orders, told, drawn } = drawing();
  drawer.follow("/dashboard/orders", 0);
  await orders.come();
  drawer.follow("/dashboard/orders?page=2", 0);
  assert.deepEqual(told, [
    "clear",
    "drawn /dashboard/orders",
    "moved /dashboard/orders?page=2",
  ]);
  assert.deepEqual(drawn(), [orders.component, null]);
  assert.equal(orders.asked(), 1);
});

test("the pane that stood stays until the code of the next one is there, and the page around it is asked for once", async () => {
  const { drawer, settings, shop, team, told, drawn } = drawing();
  drawer.follow("/dashboard/settings/shop", 0);
  await settings.come();
  await shop.come();
  assert.deepEqual(drawn(), [settings.component, shop.component]);

  drawer.follow("/dashboard/settings/team", 0);
  await settle();
  assert.deepEqual(drawn(), [settings.component, shop.component]);
  await team.come();
  assert.deepEqual(drawn(), [settings.component, team.component]);
  assert.equal(settings.asked(), 1);
  assert.equal(told.filter((one) => one === "clear").length, 1);
});

test("an address that moves while the code is on its way is caught up with", async () => {
  const { drawer, settings, shop, team, told } = drawing();
  drawer.follow("/dashboard/settings/shop", 0);
  drawer.follow("/dashboard/settings/shop?tab=2", 0);
  await settings.come();
  await shop.come();
  assert.equal(told.at(-1), "moved /dashboard/settings/shop?tab=2");

  drawer.follow("/dashboard/settings/team", 0);
  drawer.follow("/dashboard/settings/shop?tab=3", 0);
  await team.come();
  assert.equal(told.at(-1), "moved /dashboard/settings/shop?tab=3");
});

test("a page that comes after the turn has gone far away is not drawn", async () => {
  const { drawer, orders, told } = drawing();
  drawer.follow("/dashboard/orders", 0);
  drawer.clear();
  await orders.come();
  assert.deepEqual(told, ["clear", "clear"]);
});

test("another number of the draw draws the page anew, without asking for its code again", async () => {
  const { drawer, orders, told } = drawing();
  drawer.follow("/dashboard/orders", 0);
  await orders.come();
  drawer.follow("/dashboard/orders", 1);
  await settle();
  assert.deepEqual(told, [
    "clear",
    "drawn /dashboard/orders",
    "clear",
    "drawn /dashboard/orders",
  ]);
  assert.equal(orders.asked(), 1);
});

test("code that did not come is asked for again by the second try alone", async () => {
  const { drawer, orders, told } = drawing();
  drawer.follow("/dashboard/orders", 0);
  await orders.fail();
  assert.deepEqual(told, ["clear", "failed"]);
  drawer.follow("/dashboard/orders?page=2", 0);
  await settle();
  assert.equal(orders.asked(), 1);

  drawer.retry();
  await settle();
  assert.equal(orders.asked(), 2);
  await orders.come();
  assert.equal(told.at(-1), "drawn /dashboard/orders?page=2");
});
