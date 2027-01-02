import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { inspect } from "node:util";

import {
  kit,
  KitFault,
  type Kit,
  type Person,
  type Shop,
} from "./browserkit.ts";

const PERSON: Person = {
  id: "person-1",
  address: "first+test@shop.example",
  session: "session-of-the-test",
};
const SHOP: Shop = {
  id: "shop-1",
  merchantId: "merchant-1",
  name: "First shop",
  key: "key-of-the-test",
};
const LINK = "https://shop.example/open?word=link-of-the-test";

interface Question {
  method: string | undefined;
  path: string | undefined;
  /** Undefined where the question has none. */
  body: unknown;
}

/** Sets BROWSERKIT_URL, or takes it away, until the test has ended. */
function setAddress(t: TestContext, address: string | undefined) {
  const before = process.env.BROWSERKIT_URL;
  const set = (value: string | undefined) => {
    if (value === undefined) delete process.env.BROWSERKIT_URL;
    else process.env.BROWSERKIT_URL = value;
  };
  set(address);
  t.after(() => set(before));
}

/** A server in the place of the kit. `questions` are those it was asked, and `answer` says what it does with the next one. */
async function startServer(t: TestContext) {
  const server = {
    questions: [] as Question[],
    answer: (_response: ServerResponse): void => {},
  };
  const http = createServer((request, response) => {
    let text = "";
    request.setEncoding("utf8").on("data", (part: string) => {
      text += part;
    });
    request.on("end", () => {
      server.questions.push({
        method: request.method,
        path: request.url,
        body: text === "" ? undefined : JSON.parse(text),
      });
      server.answer(response);
    });
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  t.after(() => {
    http.close();
    http.closeAllConnections();
  });
  setAddress(t, `http://127.0.0.1:${(http.address() as AddressInfo).port}`);
  return server;
}

const answerWith =
  (body: unknown, status = 200) =>
  (response: ServerResponse) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  };

/** The fault with which a call ends. */
async function faultOf(call: Promise<unknown>): Promise<KitFault> {
  const error = await call.then(
    () => assert.fail("the call gave an answer"),
    (reason: unknown) => reason,
  );
  assert.ok(error instanceof KitFault);
  return error;
}

test("BROW-0042 each question to the kit has its path and its body, and gives its answer", async (t) => {
  const server = await startServer(t);
  const mails = [
    { id: "mail-2", link: LINK },
    { id: "mail-1", link: "https://shop.example/open?word=older" },
  ];
  const engine = { url: "http://127.0.0.1:1", commit: "0123abc" };
  const wholeEngine = {
    ...engine,
    proxy: "http://127.0.0.1:2",
    appOrigin: "http://127.0.0.1:3",
    appEngineUrl: "http://127.0.0.1:4",
    ourUrl: "http://127.0.0.1:5",
    cookie: "name-of-the-cookie",
  };
  const wholeShop = {
    ...SHOP,
    dashboardUrl: "http://127.0.0.1:6",
    dashboardSession: "session-of-the-dashboard",
  };

  const rows: {
    call: (kit: Kit) => Promise<unknown>;
    question: [method: string, path: string, body?: unknown];
    answer: unknown;
    /** What the call gives, where it is not the answer itself. */
    given?: { value: unknown };
  }[] = [
    {
      call: (kit) => kit.person(),
      question: ["POST", "/persons", {}],
      answer: PERSON,
    },
    {
      call: (kit) => kit.mails(PERSON.address),
      question: ["GET", "/mails?address=first%2Btest%40shop.example"],
      answer: { mails },
      given: { value: mails },
    },
    {
      call: (kit) => kit.shop({ person: PERSON, name: SHOP.name }),
      question: ["POST", "/shops", { person: PERSON.id, name: SHOP.name }],
      answer: SHOP,
    },
    {
      call: (kit) =>
        kit.shop({ person: PERSON, name: SHOP.name, language: "de" }),
      question: [
        "POST",
        "/shops",
        { person: PERSON.id, name: SHOP.name, language: "de" },
      ],
      answer: wholeShop,
    },
    {
      call: (kit) => kit.packageOf(SHOP, true),
      question: ["POST", "/packages", { shop: SHOP.id, on: true }],
      answer: {},
      given: { value: undefined },
    },
    {
      call: (kit) => kit.packageOf(SHOP, false),
      question: ["POST", "/packages", { shop: SHOP.id, on: false }],
      answer: {},
      given: { value: undefined },
    },
    {
      call: (kit) => kit.dashboard("http://127.0.0.1:7"),
      question: ["PUT", "/dashboard", { url: "http://127.0.0.1:7" }],
      answer: {},
      given: { value: undefined },
    },
    {
      call: (kit) => kit.names("shop.example", ["one", "two"]),
      question: [
        "POST",
        "/names",
        { name: "shop.example", texts: ["one", "two"] },
      ],
      answer: {},
      given: { value: undefined },
    },
    {
      call: (kit) => kit.engine(),
      question: ["GET", "/engine"],
      answer: engine,
    },
    {
      call: (kit) => kit.engine(),
      question: ["GET", "/engine"],
      answer: wholeEngine,
    },
  ];

  for (const { call, question, answer, given } of rows) {
    server.questions = [];
    server.answer = answerWith(answer);
    const value = await call(kit());
    const [method, path, body] = question;
    assert.deepEqual(server.questions, [{ method, path, body }]);
    // A field that is missing in the answer is missing here too: one that is there as undefined would not be equal.
    assert.deepEqual(value, given ? given.value : answer);
  }
});

test("a refusal of the kit is told by its code and its path, without a secret", async (t) => {
  const server = await startServer(t);
  server.answer = answerWith(
    {
      code: "shop.name_taken",
      message: `${PERSON.session} ${SHOP.key} ${LINK}`,
    },
    422,
  );

  for (const [call, path] of [
    [() => kit().shop({ person: PERSON, name: SHOP.name }), "/shops"],
    [() => kit().mails(PERSON.address), "/mails"],
  ] as const) {
    const fault = await faultOf(call());
    assert.equal(fault.code, "shop.name_taken");
    assert.equal(fault.path, path);
    assert.equal(fault.message, `shop.name_taken at ${path}`);
    for (const text of [
      fault.message,
      fault.stack ?? "",
      JSON.stringify(fault),
      inspect(fault),
    ])
      for (const secret of [
        PERSON.session,
        SHOP.key,
        LINK,
        PERSON.address,
        encodeURIComponent(PERSON.address),
      ])
        assert.ok(!text.includes(secret));
  }
});

test("a kit that breaks off or answers in another form is told as a fault", async (t) => {
  const server = await startServer(t);

  // It closes the connection before its answer, and in the middle of it.
  for (const breakOff of [
    (response: ServerResponse) => response.destroy(),
    (response: ServerResponse) => {
      response.writeHead(200, { "content-length": "100" });
      response.write('{"id":', () => response.destroy());
    },
  ]) {
    server.questions = [];
    server.answer = breakOff;
    const fault = await faultOf(kit().person());
    assert.equal(fault.code, "no_answer");
    assert.equal(fault.path, "/persons");
    assert.equal(server.questions.length, 1);
  }

  // It never answers. The test does not wait the 30 seconds: it looks that they are asked for, and ends them once the kit has the question.
  const wait = new AbortController();
  const waits = t.mock.method(AbortSignal, "timeout", () => wait.signal);
  server.questions = [];
  server.answer = () => wait.abort();
  assert.equal((await faultOf(kit().person())).code, "no_answer");
  assert.equal(server.questions.length, 1);
  assert.deepEqual(
    waits.mock.calls.map((call) => call.arguments),
    [[30_000]],
  );
  waits.mock.restore();

  const { session, ...withoutSession } = PERSON;
  const rows: [
    call: (kit: Kit) => Promise<unknown>,
    answer: unknown,
    status?: number,
  ][] = [
    [(kit) => kit.person(), withoutSession],
    [(kit) => kit.person(), { ...PERSON, session: 1 }],
    [(kit) => kit.person(), [PERSON]],
    [(kit) => kit.person(), `no JSON, but ${session}`],
    [(kit) => kit.engine(), { url: "a", commit: "b", proxy: null }],
    [(kit) => kit.mails(PERSON.address), {}],
    [(kit) => kit.mails(PERSON.address), { mails: [{ id: "mail-1" }] }],
    [(kit) => kit.packageOf(SHOP, true), ""],
    [(kit) => kit.person(), { message: session }, 500],
    [(kit) => kit.dashboard("http://127.0.0.1:1"), {}, 302],
  ];
  for (const [call, answer, status] of rows) {
    server.answer = answerWith(answer, status);
    const fault = await faultOf(call(kit()));
    assert.equal(fault.code, "answer_of_another_form");
    assert.ok(!inspect(fault).includes(session));
  }

  for (const address of [undefined, ""]) {
    setAddress(t, address);
    assert.throws(() => kit(), /BROWSERKIT_URL is not set/);
  }
});
