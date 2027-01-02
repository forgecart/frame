import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { makeComposerAttachments } from "./composer-attachments.ts";
import type { PictureSource } from "./picture-fit.ts";

/** What was promised and is settled by now has had its effect after this. */
const settled = () => new Promise<void>((over) => setImmediate(over));

const GIF = "GIF89a";
const PNG = "\x89PNG\r\n\x1a\n";

/** A file whose first bytes are those of its kind. Its size is what the store is told of it. */
function fileOf(name: string, size = 10, head = PNG): File {
  const file = new File([Buffer.from(head, "latin1")], name);
  sizes.set(file, size);
  return file;
}
const sizes = new WeakMap<File, number>();

/** The store over a browser that the test answers by hand where it `waits`. */
function boxOf(t: TestContext, { waits = false } = {}) {
  const told: string[] = [];
  /** The addresses that were made and not given back. */
  const addresses = new Set<string>();
  t.mock.method(URL, "createObjectURL", () => {
    const address = `blob:${crypto.randomUUID()}`;
    addresses.add(address);
    return address;
  });
  t.mock.method(URL, "revokeObjectURL", (address: string) => {
    assert.ok(addresses.delete(address), "it is given back once");
  });

  /** The files that are being read, by their names. */
  const reading = new Map<string, () => void>();
  const drawn: [number, number][] = [];
  const box = { takes: true };
  const store = makeComposerAttachments({
    tell: (reason) => told.push(reason),
    mayTake: () => box.takes,
    async sourceOf(file) {
      if (waits)
        await new Promise<void>((over) => reading.set(file.name, over));
      if (file.name === "broken") return null;
      const source: PictureSource = {
        kind: (await file.text()).startsWith(GIF) ? "image/gif" : "image/png",
        bytes: new Uint8Array(sizes.get(file)!),
        width: 2_000,
        height: 1_000,
      };
      return source;
    },
    // The first step leaves half of it, and the next ones less.
    draw({ bytes }, { side, quality }) {
      drawn.push([side, quality]);
      const length = Math.round((bytes.length * quality) / 1.7);
      return Promise.resolve({
        kind: "image/webp",
        bytes: new Uint8Array(length),
      });
    },
  });
  const now = () => store.getState();
  return {
    now,
    told,
    addresses,
    drawn,
    box,
    reading,
    names: () => now().chips.map(({ name }) => name),
    sizes: () =>
      now()
        .taken()
        ?.map(({ bytes }) => bytes.length),
    /** Waits until `is` says yes. */
    async until(is: () => boolean) {
      for (let round = 0; !is(); round += 1) {
        assert.ok(round < 1_000, "it never came");
        await settled();
      }
    },
    /** Adds a batch and waits until it was taken or refused. */
    async add(...files: File[]) {
      now().add(files);
      assert.equal(now().isReady, false);
      await this.until(() => now().isReady);
    },
  };
}

test("pictures stand in the order in which they came, and the message waits for the last one", async (t) => {
  const { now, names, until, reading, sizes, told } = boxOf(t, { waits: true });
  assert.equal(now().isReady, true);
  now().add([fileOf("a", 1), fileOf("b", 2), fileOf("c", 3)]);
  assert.equal(now().isReady, false);

  await until(() => now().chips.length > 0);
  const statuses = () => now().chips.map(({ status }) => status);
  assert.deepEqual(names(), ["a", "b", "c"]);
  assert.deepEqual(statuses(), ["reading", "reading", "reading"]);
  assert.equal(now().chips[1].preview, null);
  assert.equal(now().isReady, false);
  assert.equal(now().taken(), null);

  await until(() => reading.size === 3);
  reading.get("b")!();
  await until(() => statuses().includes("done"));
  assert.deepEqual(statuses(), ["reading", "done", "reading"]);
  assert.match(now().chips[1].preview!, /^blob:/);
  reading.get("c")!();
  await until(() => statuses()[2] === "done");
  assert.equal(now().isReady, false);

  reading.get("a")!();
  await until(() => now().isReady);
  assert.deepEqual(names(), ["a", "b", "c"]);
  assert.deepEqual(sizes(), [1, 2, 3]);
  assert.deepEqual(told, []);
});

test("a batch that cannot be taken leaves what was there", async (t) => {
  const box = boxOf(t);
  await box.add(fileOf("first"));
  const before = box.now().taken();

  const refusals: [string, File[]][] = [
    ["wrongKind", [fileOf("a"), fileOf("broken"), fileOf("broken")]],
    ["wrongKind", [fileOf("a"), fileOf("words", 10, "words")]],
    ["tooMany", [1, 2, 3, 4].map((name) => fileOf(`${name}`, 10, "words"))],
    ["tooLarge", [fileOf("a"), fileOf("b", 590_001, GIF)]],
  ];
  for (const [reason, files] of refusals) {
    await box.add(...files);
    assert.deepEqual(box.told.splice(0), [reason]);
    assert.deepEqual(box.names(), ["first"]);
    assert.equal(box.now().taken(), before);
    assert.equal(box.addresses.size, 1);
  }
});

test("batches go one after the other, each judged by what is there then", async (t) => {
  const { now, names, until, told } = boxOf(t);
  now().add([fileOf("a"), fileOf("b"), fileOf("broken")]);
  now().add([fileOf("c"), fileOf("d"), fileOf("e")]);
  now().add([fileOf("f"), fileOf("g")]);
  now().add([fileOf("h")]);
  await until(() => now().isReady);
  assert.deepEqual(names(), ["c", "d", "e", "h"]);
  assert.deepEqual(told, ["wrongKind", "tooMany"]);
});

test("a picture that is taken out while it is read is asked no more", async (t) => {
  const { now, names, until, told, reading } = boxOf(t, { waits: true });
  now().add([fileOf("a"), fileOf("broken")]);
  await until(() => reading.size === 2);
  now().remove(now().chips[1].key);
  reading.forEach((over) => over());
  await until(() => now().isReady);
  assert.deepEqual(names(), ["a"]);
  assert.deepEqual(told, []);
});

test("an earlier picture is larger again when another one is taken out", async (t) => {
  const box = boxOf(t);
  await box.add(fileOf("a", 500_000));
  assert.deepEqual(box.sizes(), [500_000]);
  await box.add(fileOf("b", 400_000));
  assert.deepEqual(box.sizes(), [250_000, 200_000]);
  assert.deepEqual(box.drawn, [
    [1_568, 0.85],
    [1_568, 0.85],
  ]);

  box.now().remove(box.now().chips[1].key);
  assert.equal(box.now().isReady, false);
  await box.until(() => box.now().isReady);
  assert.deepEqual(box.sizes(), [500_000]);
  assert.equal(box.addresses.size, 1);
});

test("a file that is dropped never takes the page away", async (t) => {
  const { now, names, until, box } = boxOf(t);
  /** An event of the browser with these files, and what was done with it. */
  function eventOf(...files: File[]) {
    const done: string[] = [];
    const carried = { files } as unknown as DataTransfer;
    return {
      done,
      clipboardData: carried,
      dataTransfer: carried,
      preventDefault: () => void done.push("prevented"),
      stopPropagation: () => void done.push("stopped"),
    };
  }

  const words = eventOf();
  now().pasted(words);
  assert.deepEqual(words.done, []);
  assert.equal(now().isReady, true);

  const shot = eventOf(fileOf("shot"));
  now().pasted(shot);
  assert.deepEqual(shot.done, ["prevented"]);
  await until(() => now().isReady);
  assert.deepEqual(names(), ["shot"]);

  const held = eventOf();
  now().draggedOver(held);
  assert.equal(now().isDragging, true);
  now().dragLeft(held);
  assert.equal(now().isDragging, false);
  now().draggedOver(held);
  const drop = eventOf(fileOf("drop"));
  now().dropped(drop);
  assert.equal(now().isDragging, false);
  assert.deepEqual(drop.done, ["prevented", "stopped"]);
  await until(() => now().isReady);
  assert.deepEqual(names(), ["shot", "drop"]);

  box.takes = false;
  const late = eventOf(fileOf("late"));
  now().draggedOver(late);
  assert.equal(now().isDragging, false);
  now().dropped(late);
  assert.equal(now().isDragging, false);
  assert.deepEqual(late.done, ["prevented", "stopped", "prevented", "stopped"]);
  const lateShot = eventOf(fileOf("late"));
  now().pasted(lateShot);
  assert.deepEqual(lateShot.done, []);
  assert.equal(now().isReady, true);
  assert.deepEqual(names(), ["shot", "drop"]);
});

test("the same file can be picked again", async (t) => {
  const { now, names, until } = boxOf(t);
  const field = { files: [fileOf("a")], value: "C:\\fakepath\\a" };
  now().picked({ target: field as unknown as EventTarget });
  assert.equal(field.value, "");
  await until(() => now().isReady);
  assert.deepEqual(names(), ["a"]);
});

test("CPNL-0280 pictures that come back stand in front, and none is dropped", async (t) => {
  const box = boxOf(t);
  const { now } = box;
  await box.add(fileOf("a", 1), fileOf("b", 2));
  const gone = now().taken()!;
  now().clear();
  assert.deepEqual(now().chips, []);
  assert.deepEqual(now().taken(), []);
  assert.equal(box.addresses.size, 0);

  await box.add(fileOf("c", 3), fileOf("d", 4), fileOf("e", 5));
  now().putBack(gone);
  assert.deepEqual(box.names(), ["a", "b", "c", "d", "e"]);
  assert.equal(box.addresses.size, 5);
  for (let round = 0; round < 10; round += 1) await settled();
  assert.deepEqual(box.told, ["tooMany"]);
  assert.equal(now().isReady, false);

  now().remove(now().chips[2].key);
  await box.until(() => now().isReady);
  assert.deepEqual(box.names(), ["a", "b", "d", "e"]);
  assert.deepEqual(box.sizes(), [1, 2, 4, 5]);
  assert.deepEqual(box.told, ["tooMany"]);
});

test("pictures that come back and do not fit wait until enough were taken out", async (t) => {
  const box = boxOf(t);
  const { now } = box;
  await box.add(fileOf("a", 300_000, GIF));
  const gone = now().taken()!;
  now().clear();
  await box.add(fileOf("b", 300_000, GIF));
  now().putBack(gone);
  await box.until(() => box.told.length > 0);
  await settled();
  assert.deepEqual(box.told, ["tooLarge"]);
  assert.deepEqual(box.names(), ["a", "b"]);
  assert.equal(now().isReady, false);

  now().remove(now().chips[1].key);
  await box.until(() => now().isReady);
  assert.deepEqual(box.names(), ["a"]);
  assert.deepEqual(box.told, ["tooLarge"]);
});

test("pictures of a box that is gone come back to the next one with their names", async (t) => {
  const first = boxOf(t);
  await first.add(fileOf("a", 1));
  const gone = first.now().taken()!;
  first.now().end();
  assert.equal(first.addresses.size, 0);

  const next = boxOf(t);
  next.now().putBack(gone);
  await next.until(() => next.now().isReady);
  assert.deepEqual(next.names(), ["a"]);
  assert.deepEqual(next.sizes(), [1]);
});

test("a box that is gone tells nothing any more", async (t) => {
  const { now, until, told, addresses, reading } = boxOf(t, { waits: true });
  now().add([fileOf("a"), fileOf("broken")]);
  now().add([fileOf("words", 10, "words")]);
  await until(() => reading.size === 2);
  now().end();
  reading.forEach((over) => over());
  await until(() => now().isReady);
  now().add([fileOf("words", 10, "words")]);
  for (let round = 0; round < 10; round += 1) await settled();
  assert.deepEqual(told, []);
  assert.deepEqual(now().chips, []);
  assert.equal(addresses.size, 0);
});
