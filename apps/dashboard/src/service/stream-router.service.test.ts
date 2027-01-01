import assert from "node:assert/strict";
import { test } from "node:test";

import type { PageFile } from "../page/page-file.ts";
import { turnStampOf } from "../util/stream/stream-nav-state.ts";
import {
  createStreamRouter,
  type StreamBrowser,
  type StreamSurroundings,
} from "./stream-router.service.ts";
import { createStreamTurnOutlet } from "./stream-turn-outlet.service.ts";
import { createStreamStore } from "./stream.service.ts";

/** The pages of the dashboard in these tests; none of them is drawn. */
const PAGES: readonly PageFile[] = [
  pageAt("/dashboard"),
  pageAt("/dashboard/orders"),
  pageAt("/dashboard/orders/:id"),
  { ...pageAt("/dashboard/settings"), panes: "settings" },
  { ...pageAt("/dashboard/settings/shop"), under: "settings" },
  { ...pageAt("/dashboard/settings/team"), under: "settings" },
];

function pageAt(address: string): PageFile {
  return {
    address,
    title: address,
    load: () => Promise.reject(new Error("no page is drawn here")),
  };
}

interface Entry {
  url: string;
  state: unknown;
}

/** What Next.js keeps in an entry: a word of the window that wrote it. */
function nextOf(window: string) {
  return { __NA: true, window };
}

/**
 * The history of a browser with Next.js in it, as it was measured: a state without
 * its own word gets what it keeps in the entry on the screen, and it hears the address.
 */
function openBrowser(...entries: Entry[]) {
  const origin = "https://shop.example";
  let at = entries.length - 1;
  const heard: string[] = [];
  const listeners = new Map<string, (event: never) => void>();
  const shown = () => new URL(entries[at].url, origin);

  function write(add: boolean) {
    return (data: unknown, _: string, url?: string | URL | null) => {
      const to = String(url ?? entries[at].url);
      let state = data;
      if (!Object.hasOwn(data ?? {}, "__NA")) {
        const { __NA, window } = Object(entries[at].state);
        state = { ...Object(data), __NA, window };
        heard.push(to);
      }
      if (add) entries.splice((at += 1), Infinity, { url: to, state });
      else entries[at] = { url: to, state };
    };
  }

  const hearing = {
    addEventListener: (kind: string, listener: (event: never) => void) =>
      listeners.set(kind, listener),
    removeEventListener: (kind: string) => listeners.delete(kind),
  };
  const browser = {
    ...hearing,
    document: hearing,
    history: {
      get state() {
        return entries[at].state;
      },
      pushState: write(true),
      replaceState: write(false),
    },
    location: {
      get pathname() {
        return shown().pathname;
      },
      get search() {
        return shown().search;
      },
      get hash() {
        return shown().hash;
      },
      origin,
    },
  };
  return {
    browser: browser as unknown as StreamBrowser,
    entries,
    heard,
    listeners,
    url: () => entries[at].url,
    stamp: () => turnStampOf(entries[at].state),
    /** A step back or forward, and the moment until it has landed. */
    async step(by: number) {
      at += by;
      let isStopped = false;
      listeners.get("popstate")?.({
        state: entries[at].state,
        stopImmediatePropagation() {
          isStopped = true;
        },
      } as never);
      await new Promise((done) => setTimeout(done));
      return { isStopped };
    },
  };
}

/** A window that opened at `url`, and what goes on in it. */
function openWindow(
  url: string,
  {
    layout = "stream",
    before = [],
  }: { layout?: StreamSurroundings["layout"]; before?: Entry[] } = {},
) {
  const window = openBrowser(...before, { url, state: nextOf("this") });
  const store = createStreamStore();
  const router = createStreamRouter(
    store,
    createStreamTurnOutlet(PAGES),
    () => window.browser,
  );
  router.follow({ scope: "shop", layout });
  const leave = router.arm();
  const stream = store.getState;
  return {
    ...window,
    router,
    stream,
    leave,
    /** The addresses of the opened pages, from the top to the foot. */
    opened: () =>
      stream().entries.flatMap(({ turn }) =>
        turn.kind === "page" ? [turn.url] : [],
      ),
  };
}

test("the page the browser shows is the first turn, and its entry keeps what Next.js wrote there", () => {
  const { stream, entries, opened, stamp } = openWindow(
    "/dashboard/orders?page=2",
  );
  assert.deepEqual(opened(), ["/dashboard/orders?page=2"]);
  assert.equal(stamp(), stream().address);
  assert.deepEqual(entries[0].state, {
    ...nextOf("this"),
    fcTurn: stream().address,
  });
});

test("the word for the layout is no part of the first page's address, and stays in the browser's for the one who reads it", () => {
  const { opened, url } = openWindow("/dashboard/orders?layout=classic&page=2");
  assert.deepEqual(opened(), ["/dashboard/orders?page=2"]);
  assert.equal(url(), "/dashboard/orders?layout=classic&page=2");
});

test("another page gets an entry of its own, and Next.js hears each address", async () => {
  const { router, stream, opened, entries, heard } = openWindow("/dashboard");
  const home = stream().address;
  assert.equal(await router.go("/dashboard/orders"), true);
  const orders = stream().address;
  assert.deepEqual(opened(), ["/dashboard", "/dashboard/orders"]);
  assert.deepEqual(entries, [
    { url: "/dashboard", state: { ...nextOf("this"), fcTurn: home } },
    { url: "/dashboard/orders", state: { ...nextOf("this"), fcTurn: orders } },
  ]);
  assert.deepEqual(heard, ["/dashboard/orders"]);
  assert.equal(stream().navigating, false);
});

test("of many changes of a query in a row Next.js hears the first ones alone, and each has the right address and its stamp", async () => {
  const { router, stream, entries, heard, url, stamp } =
    openWindow("/dashboard/orders");
  const from = stream().address;
  for (let letter = 1; letter <= 60; letter += 1) {
    await router.go(`/dashboard/orders?q=${letter}`, { from, replace: true });
    assert.equal(url(), `/dashboard/orders?q=${letter}`);
    assert.equal(stamp(), from);
  }
  assert.equal(heard.length, 40);
  assert.deepEqual(
    entries.map(({ state }) => state),
    [{ ...nextOf("this"), fcTurn: from }],
  );
});

test("the page that is open, asked for again, adds no entry", async () => {
  const { router, entries, opened } = openWindow("/dashboard/orders");
  await router.go("/dashboard/orders");
  assert.equal(entries.length, 1);
  assert.deepEqual(opened(), ["/dashboard/orders"]);
});

test("an answer that opens the address that is shown gets a turn and an entry of its own, and Back leads to the older one", async () => {
  const { router, stream, entries, step, opened } =
    openWindow("/dashboard/orders");
  const older = stream().address;
  await router.go("/dashboard/orders", { answer: true });
  assert.deepEqual(opened(), ["/dashboard/orders", "/dashboard/orders"]);
  assert.equal(entries.length, 2);
  assert.notEqual(stream().address, older);
  await step(-1);
  assert.equal(stream().address, older);
});

test("an address below the dashboard that no page has leads to the first page", async () => {
  const { router, url, opened } = openWindow("/dashboard/orders");
  await router.go("/dashboard/nobody");
  assert.equal(url(), "/dashboard");
  assert.deepEqual(opened(), ["/dashboard/orders", "/dashboard"]);
});

test("Back goes to the turn of the entry, and Next.js does not hear of it before its own things are in the entry", async () => {
  const { router, stream, step, heard, entries } = openWindow("/dashboard");
  const home = stream().address;
  await router.go("/dashboard/orders");
  heard.length = 0;
  assert.deepEqual(await step(-1), { isStopped: true });
  assert.equal(stream().address, home);
  assert.deepEqual(heard, ["/dashboard"]);
  assert.deepEqual(entries[0].state, { ...nextOf("this"), fcTurn: home });
});

test("an entry from before a reload opens its page anew and gets what Next.js keeps of this window", async () => {
  const { stream, step, entries, opened } = openWindow("/dashboard/orders", {
    before: [
      {
        url: "/dashboard",
        state: { ...nextOf("the one before"), fcTurn: "gone.1" },
      },
    ],
  });
  await step(-1);
  assert.deepEqual(opened(), ["/dashboard/orders", "/dashboard"]);
  assert.deepEqual(entries[0].state, {
    ...nextOf("this"),
    fcTurn: stream().address,
  });
});

test("an entry that nobody wrote, with no state at all, opens like a new address", async () => {
  const { stream, step, opened, stamp } = openWindow("/dashboard/orders", {
    before: [{ url: "/dashboard/orders/7", state: null }],
  });
  await step(-1);
  assert.deepEqual(opened(), ["/dashboard/orders", "/dashboard/orders/7"]);
  assert.equal(stamp(), stream().address);
});

test("a step to a page outside of the dashboard is left to Next.js", async () => {
  const { step, opened } = openWindow("/dashboard", {
    before: [{ url: "/parts", state: nextOf("this") }],
  });
  assert.deepEqual(await step(-1), { isStopped: false });
  assert.deepEqual(opened(), ["/dashboard"]);
});

test("an entry that lost its stamp has it again before the browser goes on", async () => {
  const { router, browser, stream, step, opened } =
    openWindow("/dashboard/orders");
  const orders = stream().address;
  browser.history.replaceState(nextOf("this"), "");
  await router.go("/dashboard");
  await step(-1);
  assert.equal(stream().address, orders);
  assert.deepEqual(opened(), ["/dashboard/orders", "/dashboard"]);
});

test("an entry that Next.js wrote anew gets its turn back, and the next step hands on what Next.js keeps now", async () => {
  const { router, browser, stream, step, entries, leave } =
    openWindow("/dashboard");
  const home = stream().address;
  await router.go("/dashboard/orders");
  const orders = stream().address;

  browser.history.replaceState(nextOf("read again"), "");
  router.takeOver();
  const taken = entries[1].state;
  assert.deepEqual(taken, { ...nextOf("read again"), fcTurn: orders });
  assert.equal(entries[1].url, "/dashboard/orders");

  // It has its stamp, so it is not written once more.
  router.takeOver();
  assert.equal(entries[1].state, taken);

  await step(-1);
  assert.deepEqual(entries[0].state, {
    ...nextOf("read again"),
    fcTurn: home,
  });

  leave();
  browser.history.replaceState(nextOf("after the shell"), "");
  router.takeOver();
  assert.deepEqual(entries[0].state, nextOf("after the shell"));
});

test("of two navigations at once the newer one lands alone", async () => {
  const { router, opened, entries } = openWindow("/dashboard");
  const answers = await Promise.all([
    router.go("/dashboard/orders/1"),
    router.go("/dashboard/orders/2"),
  ]);
  assert.deepEqual(answers, [false, true]);
  assert.deepEqual(opened(), ["/dashboard", "/dashboard/orders/2"]);
  assert.equal(entries.length, 2);
});

test("a page that is not the address changes its own query and its own pane, and replaces itself, without the browser's entry", async () => {
  const { router, stream, entries, url, opened } = openWindow(
    "/dashboard/settings/shop",
  );
  const settings = stream().address;
  await router.go("/dashboard/orders");
  const before = structuredClone(entries);

  const from = settings;
  assert.equal(
    await router.go("/dashboard/settings/shop?tab=2", { from }),
    true,
  );
  assert.deepEqual(opened(), [
    "/dashboard/settings/shop?tab=2",
    "/dashboard/orders",
  ]);
  await router.go("/dashboard/settings/team", { from });
  assert.deepEqual(opened(), ["/dashboard/settings/team", "/dashboard/orders"]);
  assert.equal(stream().pageOf(settings ?? "")?.draw, 0);
  await router.go("/dashboard/orders/7", { from, replace: true });
  assert.deepEqual(opened(), ["/dashboard/orders/7", "/dashboard/orders"]);
  assert.equal(stream().pageOf(settings ?? "")?.draw, 1);
  // It stands in no other page now.
  await router.go("/dashboard/orders/7?tab=2", { from });
  assert.deepEqual(opened(), [
    "/dashboard/orders/7?tab=2",
    "/dashboard/orders",
  ]);
  assert.deepEqual(entries, before);
  assert.equal(url(), "/dashboard/orders");

  // Another page is a turn of its own, whoever asks, and an address nobody knows replaces no entry of another's.
  await router.go("/dashboard/nobody", { from, replace: true });
  assert.deepEqual(opened(), [
    "/dashboard/orders/7?tab=2",
    "/dashboard/orders",
    "/dashboard",
  ]);
  assert.equal(entries.length, 3);
  assert.equal(await router.go("/dashboard", { from: "gone.1" }), false);
});

test("the page of the address replaces itself in its entry", async () => {
  const { router, stream, entries, opened } = openWindow("/dashboard/orders");
  const from = stream().address;
  await router.go("/dashboard/orders/7", { from, replace: true });
  assert.deepEqual(opened(), ["/dashboard/orders/7"]);
  assert.deepEqual(
    entries.map(({ url }) => url),
    ["/dashboard/orders/7"],
  );
});

test("a page that got an address without a navigation rewrites the browser's entry only when it is its own", async () => {
  const { router, stream, url, opened } = openWindow("/dashboard/orders/new");
  const form = stream().address ?? "";
  router.adoptUrl(form, "/dashboard/orders/7");
  assert.equal(url(), "/dashboard/orders/7");
  await router.go("/dashboard");
  router.adoptUrl(form, "/dashboard/orders/8");
  assert.equal(url(), "/dashboard");
  assert.deepEqual(opened(), ["/dashboard/orders/8", "/dashboard"]);
});

test("in the classic layout the open page is asked before another one takes its place, and its no puts the address back", async () => {
  const { router, stream, step, url, stamp, opened } = openWindow(
    "/dashboard",
    { layout: "classic" },
  );
  await router.go("/dashboard/orders");
  const orders = stream().address ?? "";
  let asked = 0;
  let answer = false;
  stream().guardLeave(orders, async () => {
    asked += 1;
    return answer;
  });
  // A page that holds nothing is not asked.
  await router.go("/dashboard/orders?page=2");
  assert.equal(asked, 0);

  stream().hold(orders, true);
  await router.go("/dashboard/orders?page=3");
  assert.equal(asked, 0);
  assert.equal(await router.go("/dashboard/orders/7"), false);
  assert.equal(asked, 1);
  assert.equal(url(), "/dashboard/orders?page=3");
  await step(-3);
  assert.equal(asked, 2);
  assert.equal(url(), "/dashboard/orders?page=3");
  assert.equal(stamp(), orders);
  assert.equal(stream().mounted, orders);
  assert.equal(stream().navigating, false);

  answer = true;
  assert.equal(await router.go("/dashboard/orders/7"), true);
  assert.deepEqual(opened(), [
    "/dashboard",
    "/dashboard/orders?page=3",
    "/dashboard/orders/7",
  ]);
});

test("in the stream layout no page goes, so none is asked", async () => {
  const { router, stream } = openWindow("/dashboard/orders");
  const orders = stream().address ?? "";
  stream().guardLeave(orders, () => Promise.resolve(false));
  stream().hold(orders, true);
  assert.equal(await router.go("/dashboard"), true);
});

test("before the layout changes the browser goes to the page in view, and Back still leads to the one opened last", async () => {
  const { router, stream, step, url, opened } = openWindow("/dashboard");
  const home = stream().address ?? "";
  await router.go("/dashboard/orders");
  const orders = stream().address;
  await router.standOnView();
  assert.equal(stream().address, orders);

  stream().centreOn(home);
  await router.standOnView();
  assert.equal(url(), "/dashboard");
  assert.equal(stream().address, home);
  assert.equal(stream().mounted, home);
  await step(-1);
  assert.equal(stream().address, orders);
  assert.deepEqual(opened(), ["/dashboard", "/dashboard/orders"]);
});

test("a shell that leaves hears nothing more, and the next one goes on with the same pages", async () => {
  const { router, stream, leave, listeners, opened } = openWindow("/dashboard");
  await router.go("/dashboard/orders");
  const ids = stream().entries.map(({ id }) => id);
  leave();
  assert.equal(listeners.size, 0);
  assert.deepEqual(opened(), []);
  assert.equal(await router.go("/dashboard"), false);

  router.arm();
  assert.deepEqual(
    stream().entries.map(({ id }) => id),
    ids,
  );
  assert.equal(stream().address, ids[1]);
});
