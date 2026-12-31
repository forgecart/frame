import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "./fault.ts";
import { personServices } from "./person/person-services.ts";
import { sampleData, sampleStateOf, type SampleState } from "./sample-data.ts";

/** What each call answers in one state: its answer in one word, or the kind of its fault. */
async function answersOf(state: SampleState) {
  const calls = {
    ask: ({ signIn }) => signIn.askForLink("mira@shop.example", "/dashboard"),
    open: async ({ signIn }) => (await signIn.openLink("/", true)).step,
    session: async ({ signIn }) => (await signIn.read())?.emailAddress ?? null,
    person: async ({ people }) => (await people.read()).emailAddress,
    rename: async ({ people }) => {
      const names = { firstName: "New", lastName: "Name" };
      const { firstName, lastName } = await people.rename(names);
      return `${firstName} ${lastName}`;
    },
    leave: ({ signIn }) => signIn.signOut(),
  } satisfies Record<
    string,
    (data: ReturnType<typeof sampleData>) => Promise<unknown>
  >;
  const answers: Record<string, unknown> = {};
  for (const [name, call] of Object.entries(calls)) {
    answers[name] = await call(sampleData(state)).catch((fault: unknown) => {
      assert.ok(fault instanceof DataFault);
      return fault.kind;
    });
  }
  return answers;
}

test("DFND-0100 the sample answers all calls in its four states, and without the word at the start of the server nothing of it is given, whatever cookie the browser sends", async () => {
  const open = { ask: undefined, open: "signed-in", leave: undefined };
  assert.deepEqual(await answersOf("signed-in"), {
    ...open,
    session: "mira@shop.example",
    person: "mira@shop.example",
    rename: "New Name",
  });
  assert.deepEqual(await answersOf("signed-out"), {
    ...open,
    session: null,
    person: "refused",
    rename: "refused",
  });
  assert.deepEqual(await answersOf("refused"), {
    ...open,
    session: "refused",
    person: "refused",
    rename: "refused",
  });
  assert.deepEqual(await answersOf("no-answer"), {
    ask: "no-answer",
    open: "no-answer",
    session: "no-answer",
    person: "no-answer",
    rename: "no-answer",
    leave: "no-answer",
  });

  for (const cookie of [undefined, "signed-in", "second-person", "other"])
    for (const word of [undefined, "", "0", "true"])
      assert.equal(sampleStateOf(word, cookie), null);
  assert.equal(sampleStateOf("1", undefined), "signed-in");
  assert.equal(sampleStateOf("1", "second-person"), "second-person");
  assert.equal(sampleStateOf("1", "other"), "signed-in");
});

test("DFND-0101 a link that is opened in another browser is answered with the step to confirm and the address, and confirmed it leads to the page that was wanted", async () => {
  const browser = () => personServices(sampleData("signed-out"), () => {}).auth;
  const wanted = "/dashboard/products?page=2";

  const same = browser();
  await same.requestLoginLink("mira@shop.example", wanted);
  assert.deepEqual(await same.loginWithLink("a link"), {
    step: "signed-in",
    returnTo: wanted,
  });

  const other = browser();
  assert.deepEqual(await other.loginWithLink(wanted), {
    step: "confirm",
    address: "mira@shop.example",
  });
  assert.deepEqual(await other.loginWithLink(wanted, true), {
    step: "signed-in",
    returnTo: wanted,
  });
  assert.deepEqual(await other.loginWithLink("//evil.example", true), {
    step: "signed-in",
    returnTo: "/dashboard",
  });
});

test("the state after signing in or out is told to whoever keeps it", async () => {
  const kept: SampleState[] = [];
  const { signIn } = sampleData("signed-in", (state) => kept.push(state));
  await signIn.signOut();
  assert.equal(await signIn.read(), null);
  await signIn.openLink("/dashboard", true);
  assert.deepEqual(kept, ["signed-out", "signed-in"]);
});
