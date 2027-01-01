import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { personServices } from "../person/person-services.ts";
import { sampleData } from "../sample-data.ts";
import type { Shop, Shops } from "../shop/shop.ts";
import {
  openShopOf,
  storeNameOf,
  type NameStorage,
} from "./channel.service.ts";

const CUPS: Shop = {
  id: "shop-1",
  code: "blue-cups",
  name: "Blue Cups",
  siteAddress: "https://blue-cups.shop.example",
};
const PLATES: Shop = { id: "shop-2", code: "red-plates", name: "Red Plates" };
const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });

/** What one browser keeps, beginning with `text`. */
function browserWith(text?: string) {
  const kept = new Map<string, string>();
  if (text !== undefined) kept.set("fc-store-name", text);
  const storage: NameStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
  return { storage, kept: () => Object.fromEntries(kept) };
}

/** A page that was loaded anew in the browser with this storage. The engine answers with what stands in `engine` then. */
function pageOf(storage?: NameStorage, ...list: Shop[]) {
  const engine = { list, rights: [] as string[], renames: [] as string[] };
  const shops: Shops = {
    list: async () => engine.list,
    async rename(name) {
      engine.renames.push(name);
      return { ...engine.list[0], name };
    },
    rights: async () => engine.rights,
  };
  const services = personServices(
    { ...sampleData("signed-in"), shops },
    () => {},
    undefined,
    storage,
  );
  services.channel.recallStoreName();
  const { store } = services.channel;
  return {
    ...services,
    engine,
    shop: () => openShopOf(store.getState()),
    name: () => storeNameOf(store.getState()),
  };
}

test("DFND-0103 without a choice kept in this browser the first shop of the list is open", async () => {
  const browser = browserWith();
  const { channel, shop } = pageOf(browser.storage, CUPS, PLATES);
  assert.equal(shop(), null);
  await channel.fetchShop();
  assert.equal(shop(), CUPS);
  assert.deepEqual(browser.kept(), { "fc-store-name": "shop-1 Blue Cups" });
});

test("the shop whose id this browser kept is open, wherever it stands in the list, also when the server read the list", async () => {
  const browser = browserWith("shop-2 Red Plates");
  const { channel, shop } = pageOf(browser.storage, CUPS, PLATES);
  await channel.fetchShop();
  assert.equal(shop(), PLATES);

  const read = {
    session: null,
    person: null,
    shops: [CUPS, PLATES],
    rights: [],
    unconfirmed: false,
  };
  const { store, recallStoreName } = personServices(
    sampleData("signed-in"),
    () => {},
    read,
    browser.storage,
  ).channel;
  // The server knows nothing of this browser, and the first drawing is the same as its own.
  assert.equal(openShopOf(store.getState()), CUPS);
  recallStoreName();
  assert.equal(openShopOf(store.getState()), PLATES);
  assert.deepEqual(browser.kept(), { "fc-store-name": "shop-2 Red Plates" });
});

test("DFND-0104 a kept shop that the list no longer has is let go and the first of the list opens", async () => {
  const browser = browserWith("shop-9 Old Lamps");
  const { channel, engine, shop, name } = pageOf(browser.storage, CUPS, PLATES);
  await channel.fetchShop();
  assert.equal(shop(), CUPS);
  assert.equal(name(), "Blue Cups");
  assert.deepEqual(browser.kept(), { "fc-store-name": "shop-1 Blue Cups" });

  engine.list = [PLATES];
  await channel.fetchShop();
  assert.equal(shop(), PLATES);
  assert.deepEqual(browser.kept(), { "fc-store-name": "shop-2 Red Plates" });
});

test("DFND-0105 rights that were given since are there after the next read, without signing in again", async () => {
  const { channel, engine } = pageOf(undefined, CUPS);
  await channel.fetchShop();
  assert.deepEqual(channel.store.getState().rights, []);
  engine.rights = ["products"];
  await channel.fetchShop();
  assert.deepEqual(channel.store.getState().rights, ["products"]);
});

test("DFND-0116 the address of the shop's site and a rename speak of the open shop alone, and while the shop is not loaded a rename is refused", async () => {
  const browser = browserWith("shop-2 Red Plates");
  const { channel, engine, shop, name } = pageOf(browser.storage, PLATES, CUPS);
  await channel.renameStore("Too Early");
  assert.deepEqual(engine.renames, []);
  assert.equal(name(), "Red Plates");

  await channel.fetchShop();
  // The open shop has no site yet, and the one of the other shop does not stand in for it.
  assert.equal(shop()?.siteAddress, undefined);
  await channel.renameStore("Green Bowls");
  assert.deepEqual(engine.renames, ["Green Bowls"]);
  assert.equal(name(), "Green Bowls");
  assert.deepEqual(browser.kept(), { "fc-store-name": "shop-2 Green Bowls" });
  assert.equal(channel.store.getState().shops?.[1], CUPS);

  const cups = pageOf(undefined, CUPS, PLATES);
  await cups.channel.fetchShop();
  assert.equal(cups.shop()?.siteAddress, "https://blue-cups.shop.example");
});

test("DFND-0117 an empty list opens no shop, and a rename then asks nothing", async () => {
  const { channel, engine, shop, name } = pageOf(browserWith().storage);
  await channel.fetchShop();
  await channel.renameStore("Green Bowls");
  assert.deepEqual(channel.store.getState().shops, []);
  assert.equal(shop(), null);
  assert.equal(name(), null);
  assert.deepEqual(engine.renames, []);
});

test("DFND-0118 when the read of the shop fails the page stands, and the kept name is shown", async () => {
  const data = sampleData("signed-in");
  const { channel, sessionCheck } = personServices(
    { ...data, shops: { ...data.shops, list: () => Promise.reject(noAnswer) } },
    () => assert.fail("led away"),
    undefined,
    browserWith("shop-1 Blue Cups").storage,
  );
  assert.equal(storeNameOf(channel.store.getState()), null);
  channel.recallStoreName();
  assert.equal(await sessionCheck.getState().check(), true);
  assert.equal(openShopOf(channel.store.getState()), null);
  assert.equal(storeNameOf(channel.store.getState()), "Blue Cups");
});

test("DFND-0126 the open shop goes by its name, by its code while it has none, and never by another shop's", async () => {
  for (const [given, shown] of [
    ["Blue Cups", "Blue Cups"],
    ["  Blue Cups ", "Blue Cups"],
    ["", "blue-cups"],
    ["   ", "blue-cups"],
  ]) {
    const browser = browserWith("shop-2 Red Plates");
    const page = pageOf(browser.storage, { ...CUPS, name: given });
    await page.channel.fetchShop();
    assert.equal(page.name(), shown);
    assert.deepEqual(browser.kept(), { "fc-store-name": `shop-1 ${shown}` });
  }
});

test("a browser that lets no page keep anything is no error, and the name holds as long as the page is open", async () => {
  const refuse = () => {
    throw new DOMException("Not here.", "SecurityError");
  };
  const { auth, channel, engine, shop, name } = pageOf(
    { getItem: refuse, setItem: refuse, removeItem: refuse },
    CUPS,
  );
  assert.equal(name(), null);
  await channel.fetchShop();
  assert.equal(name(), "Blue Cups");
  engine.list = [PLATES, CUPS];
  await channel.fetchShop();
  assert.equal(shop(), CUPS);
  auth.logout();
  assert.equal(name(), null);
});

test("what still arrives after signing out is not kept in this browser", async () => {
  const browser = browserWith("shop-1 Blue Cups");
  const { auth, channel } = pageOf(browser.storage, CUPS);
  const reading = channel.fetchShop();
  auth.logout();
  await reading;
  assert.deepEqual(browser.kept(), {});
});
