import assert from "node:assert/strict";
import { mock, test, type TestContext } from "node:test";

import { copyText, randomUuid } from "./secure-context.util.ts";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Gives an object of the browser another `name` until the test ends. */
function standIn(t: TestContext, on: object, name: string, value: unknown) {
  const own = Object.getOwnPropertyDescriptor(on, name);
  Object.defineProperty(on, name, { value, configurable: true });
  t.after(() => {
    if (own === undefined) Reflect.deleteProperty(on, name);
    else Object.defineProperty(on, name, own);
  });
}

/** A page that writes down what is done on it. */
function pageOf(t: TestContext) {
  const done: string[] = [];
  const field = {
    value: "",
    style: {},
    setAttribute() {},
    select: () => done.push(`selected ${field.value}`),
    remove: () => done.push("taken away"),
  };
  standIn(t, globalThis, "document", {
    createElement: (name: string) => {
      done.push(`made ${name}`);
      return field;
    },
    body: { appendChild: () => done.push("put in") },
    execCommand: (command: string) => done.push(command),
  });
  return done;
}

test("DFND-0018 on a page with https the browser's own maker of ids is asked, once", (t) => {
  const own = mock.fn(() => "11111111-2222-4333-8444-555555555555");
  standIn(t, crypto, "randomUUID", own);
  assert.equal(randomUuid(), "11111111-2222-4333-8444-555555555555");
  assert.equal(own.mock.callCount(), 1);
});

test("DFND-0017 on a page without https 50 ids in a row have the right form and are all different", (t) => {
  standIn(t, crypto, "randomUUID", undefined);
  const ids = Array.from({ length: 50 }, randomUuid);
  for (const id of ids) assert.match(id, UUID_V4);
  assert.equal(new Set(ids).size, 50);
});

test("DFND-0016 where the browser has a clipboard, the text goes there and no field is made", async (t) => {
  const writeText = mock.fn(() => Promise.resolve());
  standIn(t, globalThis, "navigator", { clipboard: { writeText } });
  const done = pageOf(t);
  await copyText("A text");
  assert.deepEqual(
    writeText.mock.calls.map((call) => call.arguments),
    [["A text"]],
  );
  assert.deepEqual(done, []);
});

test("DFND-0015 without the clipboard of the browser the text goes through a field that is taken away again, and copy is asked once", async (t) => {
  standIn(t, globalThis, "navigator", {});
  const done = pageOf(t);
  await copyText("A text");
  assert.deepEqual(done, [
    "made textarea",
    "put in",
    "selected A text",
    "copy",
    "taken away",
  ]);
});
