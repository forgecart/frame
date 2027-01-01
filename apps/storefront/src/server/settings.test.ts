import assert from "node:assert/strict";
import { test } from "node:test";

import { SettingFaults, type Given } from "./setting.ts";
import { readSettings } from "./settings.ts";

/** Every setting of a workspace, each of them right. */
const WORKSPACE = {
  FORGECART_PLACE: "workspace",
  FORGECART_ENGINE_URL: "https://engine.example/api/",
  FORGECART_CREDENTIAL: "key-of-the-test",
  FORGECART_PUBLIC_ORIGIN: "https://shop.example",
  FORGECART_DASHBOARD_URL: "https://sign-in.example/shop",
  FORGECART_DEV_ORIGINS: "https://one.example, https://two.example:8443/",
  FORGECART_ERRORS_URL: "https://errors.example/told",
};

const LIVE = { ...WORKSPACE, FORGECART_PLACE: "live" };

/** What is thrown for `given`. */
function thrownFor(given: Given): SettingFaults {
  try {
    readSettings(given);
  } catch (error) {
    assert.ok(error instanceof SettingFaults);
    return error;
  }
  assert.fail("No setting is missing or wrong.");
}

const faultsOf = (given: Given) => thrownFor(given).faults;

test("APPC-0001 every setting of a place reaches the app, and on an own machine all may be missing", () => {
  assert.deepEqual(readSettings(WORKSPACE), {
    place: "workspace",
    engine: {
      url: "https://engine.example/api",
      credential: "key-of-the-test",
    },
    publicOrigin: "https://shop.example",
    dashboardUrl: "https://sign-in.example/shop",
    errorsUrl: "https://errors.example/told",
  });
  const nothing = {
    place: "own-machine",
    engine: null,
    publicOrigin: null,
    dashboardUrl: null,
    errorsUrl: null,
  };
  assert.deepEqual(readSettings({}), nothing);
  for (const blank of ["", " ", " \t "])
    assert.deepEqual(
      readSettings(
        Object.fromEntries(Object.keys(WORKSPACE).map((name) => [name, blank])),
      ),
      nothing,
    );
});

test("APPC-0002 an address is taken with its port and without the slash at its end, and one without https only for the same machine", () => {
  const originAt = (place: string, address: string) =>
    readSettings({
      ...WORKSPACE,
      FORGECART_PLACE: place,
      FORGECART_PUBLIC_ORIGIN: address,
    }).publicOrigin;
  for (const place of ["workspace", "live", "own-machine"]) {
    assert.equal(
      originAt(place, " https://shop.example:8443/ "),
      "https://shop.example:8443",
    );
    for (const address of [
      "http://localhost:3000",
      "http://127.0.0.1:9",
      "http://[::1]:3000",
    ])
      assert.equal(originAt(place, address), address, place);
  }
  for (const place of ["workspace", "live"])
    for (const address of [
      "http://shop.example",
      "http://localhost.shop.example",
    ])
      assert.deepEqual(
        faultsOf({
          ...WORKSPACE,
          FORGECART_PLACE: place,
          FORGECART_PUBLIC_ORIGIN: address,
        }),
        [
          "FORGECART_PUBLIC_ORIGIN is wrong: it has to be an address that begins with https://, without a path, a name, a password, ? or #.",
        ],
        `${place} ${address}`,
      );
  assert.equal(
    originAt("own-machine", "http://shop.example"),
    "http://shop.example",
  );
});

test("APPC-0003 an address of another form is a fault that names its setting", () => {
  for (const address of [
    "shop.example",
    "localhost:3000",
    "https:shop.example",
    "https:///shop.example",
    "https:\\\\shop.example",
    "https://",
    "javascript:alert(1)",
    "data:text/plain,a",
    "file:///a",
    "https://shop.example?",
    "https://shop.example#",
    "https://shop.example/a b",
    // Put together, since an address with a password must not stand in a public file.
    ["https://name", "shop.example"].join("@"),
    ["https://name:word", "shop.example"].join("@"),
    ["https://", "shop.example"].join("@"),
  ])
    assert.deepEqual(
      faultsOf({ ...WORKSPACE, FORGECART_ENGINE_URL: address }),
      [
        "FORGECART_ENGINE_URL is wrong: it has to be an address that begins with https://, without a name, a password, ? or #.",
      ],
      address,
    );
  for (const address of ["https://shop.example/a", "https://shop.example//"])
    assert.deepEqual(
      faultsOf({ ...WORKSPACE, FORGECART_PUBLIC_ORIGIN: address }),
      [
        "FORGECART_PUBLIC_ORIGIN is wrong: it has to be an address that begins with https://, without a path, a name, a password, ? or #.",
      ],
      address,
    );
  for (const list of [
    "https://shop.example/a",
    "https://one.example,https://shop.example/a",
    "https://one.example,,https://two.example",
    "https://one.example,",
  ])
    assert.deepEqual(
      faultsOf({ ...WORKSPACE, FORGECART_DEV_ORIGINS: list }),
      [
        "FORGECART_DEV_ORIGINS is wrong: it has to be a list of addresses with a comma between them, each one that begins with https://, without a path, a name, a password, ? or #.",
      ],
      list,
    );
  assert.deepEqual(faultsOf({ FORGECART_DASHBOARD_URL: "shop.example" }), [
    "FORGECART_DASHBOARD_URL is wrong: it has to be an address that begins with http:// or https://, without a name, a password, ? or #.",
  ]);
});

test("APPC-0004 each missing and each wrong setting is named at once, and no value is written", () => {
  const thrown = thrownFor({
    ...WORKSPACE,
    FORGECART_ENGINE_URL: undefined,
    FORGECART_DASHBOARD_URL: undefined,
    FORGECART_PUBLIC_ORIGIN: "https://shop.example/word-of-the-test",
  });
  assert.deepEqual(thrown.faults, [
    "FORGECART_ENGINE_URL is missing: where this app calls the engine.",
    "FORGECART_PUBLIC_ORIGIN is wrong: it has to be an address that begins with https://, without a path, a name, a password, ? or #.",
    "FORGECART_DASHBOARD_URL is missing: the address at which a shop owner signs in.",
  ]);
  assert.doesNotMatch(thrown.message, /word-of-the-test/);
  assert.equal("cause" in thrown, false);
  // Nobody knows which others are needed when the place is wrong.
  assert.deepEqual(faultsOf({ FORGECART_PLACE: "word-of-the-test" }), [
    "FORGECART_PLACE is wrong: it has to be workspace, live or own-machine.",
  ]);
});

test("APPC-0005 what may be missing is no fault, but the address of the engine and the key stand together", () => {
  const live = readSettings({
    ...LIVE,
    FORGECART_PUBLIC_ORIGIN: undefined,
    FORGECART_ERRORS_URL: "shop.example",
  });
  assert.equal(live.publicOrigin, null);
  assert.equal(live.errorsUrl, null);

  const url = { FORGECART_ENGINE_URL: "http://engine.example" };
  const key = { FORGECART_CREDENTIAL: "key-of-the-test" };
  assert.deepEqual(faultsOf(url), [
    "FORGECART_CREDENTIAL is missing: the key with which the storefront's server reads its shop.",
  ]);
  assert.deepEqual(faultsOf(key), [
    "FORGECART_ENGINE_URL is missing: where this app calls the engine.",
  ]);
  assert.deepEqual(readSettings({ ...url, ...key }).engine, {
    url: "http://engine.example",
    credential: "key-of-the-test",
  });
});
