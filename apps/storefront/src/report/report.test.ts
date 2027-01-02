// This file stands in both apps, byte for byte.
import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "@frame/data/fault.ts";

import { reportOf } from "./report.ts";

const ABOUT = {
  app: "dashboard",
  liveVersion: 17,
  page: "/orders/7",
  blank: false,
} as const;

const bytesOf = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).length;

/** An error with the fields of `fields`, as one of another package has them. */
const errorWith = (fields: object) =>
  Object.assign(new Error("It broke."), fields);

test("APPC-0040 a report has one form and a limit, whatever was thrown", (t) => {
  const long = new Error("😀".repeat(2_000));
  long.stack = "😀".repeat(20_000);
  const report = reportOf(long, ABOUT);
  assert.equal(report.message, "😀".repeat(1_000));
  assert.match(report.stack, /^(😀)+$/u);
  assert.ok(bytesOf(report) <= 16_384);
  assert.ok(bytesOf(report) > 16_384 - 4, "no more is cut than has to be");
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
  assert.deepEqual(Object.keys(report).sort(), [
    "app",
    "blank",
    "code",
    "id",
    "live_version",
    "message",
    "page",
    "stack",
  ]);
  assert.notEqual(reportOf(long, ABOUT).id, report.id);

  // Each of these characters takes six bytes in JSON.
  const wide = errorWith({
    message: "\u0001".repeat(2_000),
    stack: "\u0001".repeat(20_000),
    code: "\u0001".repeat(20_000),
  });
  const page = `/${"\u0001".repeat(2_000)}`;
  assert.ok(bytesOf(reportOf(wide, { ...ABOUT, page })) <= 16_384);

  const plain = errorWith({ stack: "a ".repeat(10_000) });
  const cut = reportOf(plain, { ...ABOUT, page: "/a".repeat(1_000) });
  assert.equal(cut.stack.length, 8_000);
  assert.equal(cut.page.length, 500);

  const unreadable = "An error that cannot be read.";
  const throwing = (field: string) =>
    Object.defineProperty(new Error("It broke."), field, {
      get() {
        throw new Error("No.");
      },
    });
  const thrown: [unknown, string][] = [
    ["a text", "a text"],
    ["", ""],
    [null, "null"],
    [undefined, "undefined"],
    [7, "7"],
    [Symbol("a"), "Symbol(a)"],
    [{}, "[object Object]"],
    [Object.create(null), unreadable],
    [throwing("message"), unreadable],
    [throwing("stack"), unreadable],
    [throwing("code"), unreadable],
    // The cause cannot be read, and the error itself can.
    [errorWith({ cause: throwing("name") }), "It broke."],
  ];
  for (const [value, message] of thrown) {
    const { id, stack, ...rest } = reportOf(value, ABOUT);
    assert.equal(typeof id, "string");
    assert.equal(typeof stack, "string");
    assert.deepEqual(rest, {
      app: "dashboard",
      live_version: 17,
      message,
      page: "/orders/7",
      code: "",
      blank: false,
    });
  }

  for (const liveVersion of [0, null])
    assert.ok(!("live_version" in reportOf("a", { ...ABOUT, liveVersion })));

  // A page without https cannot make an id.
  t.mock.getter(globalThis, "crypto", () => ({}));
  assert.ok(!("id" in reportOf("a", ABOUT)));
});

test("APPC-0041 an address, a key and what stands behind a question mark do not leave the app", () => {
  const word = "hunter" + "2!x";
  const long = "0123456789abcdef" + "0123456789abcdef";
  const id = "01234567-89ab-4cde-8f01-23456789abcd";

  /** The text, what has to be gone from it, and what is left. */
  const rows: [text: string, secret: string, left: string][] = [
    ["for anna@shop.example.", "anna", "for [e-mail]."],
    ["for 'o'neil+a@shop.example'", "neil", "for '[e-mail]'"],
    ["/people/anna%40shop.example/7", "anna", "/people/[e-mail]/7"],
    [`password=${word} a`, word, "password=[secret] a"],
    [`Password : ${word}, a`, word, "Password : [secret], a"],
    [`{"password":"${word}","a":1}`, word, `{"password":"[secret]","a":1}`],
    [`{ secret: '${word}' }`, word, "{ secret: '[secret]' }"],
    [`'token' => '${word}'`, word, "'token' => '[secret]'"],
    [`TOKEN=${word};a`, word, "TOKEN=[secret];a"],
    [`/a?key=${word}&b=1`, word, "/a?key=[secret]&b=1"],
    [`api_key=${word}`, word, "api_key=[secret]"],
    [`access-token: ${word}`, word, "access-token: [secret]"],
    [`accessToken: ${word}`, word, "accessToken: [secret]"],
    [`clientSecret=${word}`, word, "clientSecret=[secret]"],
    [`"token":"Bearer ${word}"`, word, `"token":"[secret]"`],
    [`password=p@ss.${word}`, word, "password=[secret]"],
    [`Authorization: Basic a, ${word}\nb`, word, "Authorization: [secret]\nb"],
    [`set-cookie: a=1; b=${word}\nb`, word, "set-cookie: [secret]\nb"],
    [`with Bearer ${word} a`, word, "with Bearer [secret] a"],
    [`with bearer ${word} a`, word, "with bearer [secret] a"],
    [`/files/${long}.js`, long, "/files/[secret].js"],
  ];
  // The same inside of a text that stands in quotes itself.
  const nested = JSON.stringify(JSON.stringify({ apiKey: word }));
  rows.push([nested, word, nested.replace(`${word}\\`, "[secret]")]);

  for (const [text, secret, left] of rows) {
    const stack = `Error: ${text}\n    at a (/src/a.ts:1:2)`;
    const report = reportOf(errorWith({ message: text, stack }), ABOUT);
    assert.equal(report.message, left);
    assert.equal(report.stack, `Error: ${left}\n    at a (/src/a.ts:1:2)`);
    const code = reportOf(errorWith({ code: text }), ABOUT);
    const page = reportOf("a", { ...ABOUT, page: text });
    assert.ok(!JSON.stringify([report, code, page]).includes(secret), text);
  }

  const kept = [
    "monkey: banana",
    `the order ${id}`,
    "a".repeat(40),
    "1".repeat(40),
    "at /node_modules/next@16.5.3/server.js:1:2",
    "the key is missing",
    'password="", a',
  ];
  for (const text of kept) assert.equal(reportOf(text, ABOUT).message, text);

  // A secret is taken out before the text is cut, so no half of it stays.
  const atTheEnd = `${"a ".repeat(490)}${long}`;
  assert.ok(!reportOf(atTheEnd, ABOUT).message.includes("0123"));

  const pages = [
    ["/orders/7?mail=a#b", "/orders/7"],
    ["/orders/7#a?b", "/orders/7"],
    ["/orders/7?a\nb", "/orders/7"],
    ["/orders/7", "/orders/7"],
  ] as const;
  for (const [page, left] of pages)
    assert.equal(reportOf("a", { ...ABOUT, page }).page, left);
});

test("APPC-0042 an engine that is away is told by one fixed word, also as the cause of another error", () => {
  const engine = (kind: string) =>
    errorWith({ name: "EngineError", kind, code: "request.timed_out" });
  const data = (kind: "refused" | "no-answer" | "said-no") =>
    new DataFault({ kind, code: "orders.failed" });
  /** An error with `cause` so many causes deep. */
  const deep = (cause: unknown, causes: number): unknown =>
    causes === 0 ? cause : new Error("a", { cause: deep(cause, causes - 1) });

  const rows: [error: unknown, code: string][] = [
    [engine("unavailable"), "unavailable"],
    [engine("unauthenticated"), "unauthenticated"],
    [engine("internal"), "internal"],
    [engine("denied"), "permission_denied"],
    [engine("busy"), "resource_exhausted"],
    [engine("cancelled"), "canceled"],
    [engine("another"), "request.timed_out"],
    [data("no-answer"), "unavailable"],
    [data("refused"), "unauthenticated"],
    [data("said-no"), "orders.failed"],
    [errorWith({ code: "ENOENT", kind: "unavailable" }), "ENOENT"],
    [errorWith({ code: 7 }), ""],
    [errorWith({ code: "", cause: engine("busy") }), "resource_exhausted"],
    ["unavailable", ""],
    [deep(engine("unavailable"), 2), "unavailable"],
    [deep(engine("unavailable"), 3), "unavailable"],
    [deep(engine("unavailable"), 4), ""],
    [deep("unavailable", 1), ""],
  ];
  for (const [error, code] of rows)
    assert.equal(reportOf(error, ABOUT).code, code);

  const own = new Error("a");
  own.cause = own;
  assert.equal(reportOf(own, ABOUT).code, "");
});
