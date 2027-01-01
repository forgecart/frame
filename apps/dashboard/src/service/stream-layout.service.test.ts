import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  ShellLayout,
  ShellLeaveCheck,
  ShellLeaving,
} from "@frame/ui/type/stream/shell-layout.types.ts";

import { askedLayout, createStreamLayout } from "./stream-layout.service.ts";
import { createStreamStore } from "./stream.service.ts";

/** The rules over a layout that is kept in memory, and begins as Stream. */
function inMemory() {
  let kept: ShellLayout = "stream";
  const layout = createStreamLayout({
    layout: () => kept,
    setLayout(next) {
      kept = next;
    },
  });
  return { layout, kept: () => kept };
}

test("DFRM-0026 a switch of the layout and signing out ask first when a page holds something; a no leaves everything as it was", async () => {
  const { layout, kept } = inMemory();
  const store = createStreamStore();
  const url = "/orders";
  const page = store.getState().land({
    verdict: { kind: "append" },
    url,
    facts: { hasPage: true, frame: "turn", family: null, host: null },
    scope: "shop",
    wroteLocation: true,
  });
  assert.ok(page !== null);

  const asked: ShellLeaving[] = [];
  let answer = false;
  const asks = () => store.getState().holding;
  layout.setLeaveCheck({
    asks,
    async mayLeave(leaving) {
      if (!asks()) return true;
      asked.push(leaving);
      return answer;
    },
  });

  store.getState().hold(page, true);
  const { state, entries } = store.getState();
  assert.equal(layout.asksBefore("switch"), true);
  assert.equal(layout.asksBefore("sign-out"), true);
  assert.equal(await layout.switchTo("classic"), false);
  assert.equal(await layout.mayLeave("sign-out"), false);
  assert.deepEqual(asked, ["switch", "sign-out"]);
  assert.equal(kept(), "stream");
  assert.equal(store.getState().state, state);
  assert.equal(store.getState().entries, entries);

  // The layout that is there already needs no question.
  assert.equal(await layout.switchTo("stream"), true);
  assert.equal(asked.length, 2);

  answer = true;
  assert.equal(await layout.switchTo("classic"), true);
  assert.equal(kept(), "classic");
  assert.equal(asked.length, 3);

  store.getState().hold(page, false);
  answer = false;
  assert.equal(layout.asksBefore("switch"), false);
  assert.equal(await layout.switchTo("stream"), true);
  assert.equal(await layout.mayLeave("sign-out"), true);
  assert.equal(kept(), "stream");
  assert.equal(asked.length, 3);
});

test("DFRM-0025 ?layout=classic in the address sets the layout once and goes from the address, and an unknown word there changes nothing", () => {
  const asked = askedLayout("?page=2&layout=classic#top");
  assert.deepEqual(asked, { layout: "classic", address: "?page=2#top" });
  assert.deepEqual(askedLayout(asked.address), {
    layout: null,
    address: "?page=2#top",
  });
  for (const address of ["?layout=rows", "?layout=", "/a?b=1#?layout=classic"])
    assert.deepEqual(askedLayout(address), { layout: null, address });
});

test("the address keeps all its other words letter by letter", () => {
  for (const [address, without] of [
    ["/dashboard?layout=stream", "/dashboard"],
    ["/dashboard?layout=stream#top", "/dashboard#top"],
    [
      "/a%20b?q=a%20b+c&layout=stream&tag=%2F&tag",
      "/a%20b?q=a%20b+c&tag=%2F&tag",
    ],
    [
      "/a?my-layout=rows&layout=stream&layout=rows#b?c",
      "/a?my-layout=rows#b?c",
    ],
  ])
    assert.deepEqual(askedLayout(address), {
      layout: "stream",
      address: without,
    });
});

test("without a check nobody is asked, and a frame that goes takes its own check alone with it", async () => {
  const { layout } = inMemory();
  assert.equal(layout.asksBefore("store"), false);
  assert.equal(await layout.mayLeave("store"), true);

  const never = (): ShellLeaveCheck => ({
    asks: () => true,
    mayLeave: async () => false,
  });
  const [older, newer] = [never(), never()];
  layout.setLeaveCheck(older);
  layout.setLeaveCheck(newer);
  layout.clearLeaveCheck(older);
  assert.equal(await layout.mayLeave("store"), false);
  layout.clearLeaveCheck(newer);
  assert.equal(await layout.mayLeave("store"), true);
});
