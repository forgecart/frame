import assert from "node:assert/strict";
import { test } from "node:test";

import { NO_CHAT_CONTEXT } from "../../type/chat-context.types.ts";
import type { StreamState } from "../../type/stream/stream.types.ts";
import { appendSaid } from "./stream-chat-turns.ts";
import {
  appendPage,
  freshOn,
  holdTurn,
  markAddress,
  MAX_STREAM_TURNS,
  pageTurn,
  retargetTurn,
  touchTurn,
  walkTo,
} from "./stream-turns.ts";

const ALONE = { family: null, host: null };

/** As many pages, `s.1` the oldest, and the newest is the address. */
function column(pages: number): StreamState {
  let state = freshOn("s", "", "/page/1", ALONE);
  for (let page = 2; page <= pages; page += 1)
    state = markAddress(appendPage(state, `/page/${String(page)}`, ALONE));
  return state;
}

function idsOf(state: StreamState): readonly string[] {
  return state.turns.map((turn) => turn.id);
}

/** The ids that stood in `before` and are gone after one page more, which stands at the end. */
function goneWithOneMore(before: StreamState): readonly string[] {
  const after = idsOf(appendPage(before, "/more", ALONE));
  assert.equal(after.length, 200);
  assert.equal(after.at(-1), "s.201");
  return idsOf(before).filter((id) => !after.includes(id));
}

test("DFRM-0023 the turn number 201 takes the oldest away, but never one that is held or typed into", () => {
  assert.equal(MAX_STREAM_TURNS, 200);
  const full = column(200);
  assert.equal(full.turns.length, 200);

  const held = holdTurn(full, "s.1", true);
  const typed = touchTurn(full, "s.1", true);
  assert.deepEqual(goneWithOneMore(full), ["s.1"]);
  assert.deepEqual(goneWithOneMore(held), ["s.2"]);
  assert.deepEqual(goneWithOneMore(typed), ["s.2"]);
  assert.deepEqual(goneWithOneMore(touchTurn(held, "s.2", true)), ["s.3"]);

  const said = appendSaid(held, {
    entryId: "u1",
    text: "hi",
    attachments: [],
    context: NO_CHAT_CONTEXT,
    at: 1,
  });
  assert.equal(said.turns.length, 200);
  assert.deepEqual(idsOf(said).slice(0, 2), ["s.1", "s.3"]);
});

test("a new page comes to the end and is the open one, and a step back moves no page", () => {
  const two = column(2);
  const three = appendPage(two, "/page/1", ALONE);
  assert.deepEqual(idsOf(three), ["s.1", "s.2", "s.3"]);
  assert.equal(three.mounted, "s.3");
  assert.equal(three.view, "s.3");
  assert.equal(three.address, "s.2");

  const back = walkTo(three, "s.1");
  assert.equal(back.turns, three.turns);
  assert.equal(back.mounted, "s.1");
});

test("a page is kept when its query or the page below its host moves, and drawn afresh for another path", () => {
  const settings = { family: null, host: "/settings" };
  const one = freshOn("s", "", "/settings/tax", settings);
  const drawOf = (url: string, facts: typeof settings | typeof ALONE) =>
    pageTurn(retargetTurn(one, "s.1", url, facts).turns, "s.1")?.draw;

  assert.equal(drawOf("/settings/tax?page=2", settings), 0);
  assert.equal(drawOf("/settings/team", settings), 0);
  assert.equal(drawOf("/orders", ALONE), 1);
  assert.equal(retargetTurn(one, "s.1", "/settings/tax", settings), one);
});
