import assert from "node:assert/strict";
import { test } from "node:test";

import { APPEARANCE_KEY } from "./first-look.ts";
import { createThemeStore, lookOf } from "./theme.service.ts";

/** A browser that keeps `text`. */
function browserWith(text: string | null) {
  return {
    text,
    getObject<T>(): T | null {
      return this.text === null ? null : (JSON.parse(this.text) as T);
    },
    setObject(key: string, value: unknown) {
      assert.equal(key, "__FORGECART_APPEARANCE_v1__");
      this.text = JSON.stringify(value);
    },
  };
}

test("DFND-0005 a stored theme that nobody knows counts as System, and the stored text keeps its five fields", () => {
  const browser = browserWith(
    '{"theme":"paper","radius":"sharp","border":"thick","glass":"off","layout":"classic"}',
  );
  const store = createThemeStore(browser);
  assert.deepEqual(lookOf(store.getState()), {
    theme: "system",
    isDarkTheme: false,
    layout: "classic",
  });

  store.getState().setLayout("stream");
  assert.equal(
    browser.text,
    '{"theme":"paper","radius":"sharp","border":"thick","glass":"off","layout":"stream"}',
  );
  store.getState().setTheme("forgecart-dark");
  assert.equal(
    browser.text,
    '{"theme":"forgecart-dark","radius":"sharp","border":"thick","glass":"off","layout":"stream"}',
  );
  assert.equal(lookOf(store.getState()).isDarkTheme, true);
});

test("a browser that keeps nothing, or a text that cannot be read, gives the standard, and a choice holds as long as the page is open", () => {
  const closed = {
    getObject() {
      throw new Error("no page may keep anything");
    },
    setObject() {
      throw new Error("no page may keep anything");
    },
  };
  for (const browser of [
    browserWith(null),
    browserWith("{"),
    browserWith('{"layout":"rows","setTheme":"none"}'),
    closed,
  ]) {
    const store = createThemeStore(browser);
    assert.deepEqual(lookOf(store.getState()), {
      theme: "system",
      isDarkTheme: false,
      layout: "stream",
    });
    store.getState().setTheme("forgecart-dark");
    assert.equal(lookOf(store.getState()).theme, "forgecart-dark");
  }
});

test("a choice of another page is taken over without its layout and without an answer", () => {
  const browser = browserWith(null);
  const store = createThemeStore(browser);
  const newValue =
    '{"theme":"forgecart-dark","radius":"default","border":"thin","glass":"frosted","layout":"classic"}';
  store.getState().follow({ key: "another", newValue });
  assert.equal(lookOf(store.getState()).theme, "system");
  store.getState().follow({ key: APPEARANCE_KEY, newValue });
  assert.deepEqual(lookOf(store.getState()), {
    theme: "forgecart-dark",
    isDarkTheme: true,
    layout: "stream",
  });
  assert.equal(browser.text, null);
});
