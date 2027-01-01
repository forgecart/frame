import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "./fault.ts";
import { sampleData, sampleStateOf, type SampleState } from "./sample-data.ts";
import { COVERS_ALL } from "./service/permission.service.ts";

/** What each call answers in one state: its answer in one word, or the kind of its fault. */
async function answersOf(state: SampleState) {
  const calls = {
    session: async ({ signIn }) => (await signIn.read())?.emailAddress ?? null,
    person: async ({ people }) => (await people.read()).emailAddress,
    shops: async ({ shops }) => (await shops.list()).map(({ name }) => name),
    rename: async ({ shops }) => (await shops.rename("Green Bowls")).name,
    rights: ({ shops }) => shops.rights(),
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

test("DFND-0100 the sample answers all calls in all its states, and without the word at the start of the server nothing of it is given, whatever cookie the browser sends", async () => {
  const signedIn = {
    session: "mira@shop.example",
    person: "mira@shop.example",
    shops: ["Blue Cups"],
    rename: "Green Bowls",
    rights: [COVERS_ALL],
  };
  assert.deepEqual(await answersOf("signed-in"), signedIn);
  assert.deepEqual(await answersOf("second-person"), {
    ...signedIn,
    session: "joon@shop.example",
    person: "joon@shop.example",
    shops: ["Red Plates"],
  });
  assert.deepEqual(await answersOf("shop-without-name"), {
    ...signedIn,
    shops: [""],
  });
  assert.deepEqual(await answersOf("without-rights"), {
    ...signedIn,
    rename: "said-no",
    rights: [],
  });
  assert.deepEqual(await answersOf("publish-live"), signedIn);
  assert.deepEqual(await answersOf("publish-read-only"), {
    ...signedIn,
    rename: "said-no",
    rights: ["workspace.deployment.read"],
  });
  assert.deepEqual(await answersOf("publish-not-allowed"), {
    ...signedIn,
    rename: "said-no",
    rights: [],
  });
  assert.deepEqual(await answersOf("domains-several"), signedIn);
  assert.deepEqual(await answersOf("domains-read-only"), {
    ...signedIn,
    rename: "said-no",
    rights: ["channel.domain.read"],
  });
  assert.deepEqual(await answersOf("domains-not-allowed"), {
    ...signedIn,
    rename: "said-no",
    rights: [],
  });
  assert.deepEqual(await answersOf("signed-out"), {
    session: null,
    person: "refused",
    shops: "refused",
    rename: "refused",
    rights: "refused",
  });
  assert.deepEqual(await answersOf("refused"), {
    session: "refused",
    person: "refused",
    shops: "refused",
    rename: "refused",
    rights: "refused",
  });
  assert.deepEqual(await answersOf("no-answer"), {
    session: "no-answer",
    person: "no-answer",
    shops: "no-answer",
    rename: "no-answer",
    rights: "no-answer",
  });

  for (const cookie of [
    undefined,
    "signed-in",
    "second-person",
    "publish-live",
    "domains-several",
    "other",
  ])
    for (const word of [undefined, "", "0", "true"])
      assert.equal(sampleStateOf(word, cookie), null);
  assert.equal(sampleStateOf("1", undefined), "signed-in");
  for (const state of [
    "second-person",
    "shop-without-name",
    "without-rights",
    "publish-live",
    "domains-several",
  ])
    assert.equal(sampleStateOf("1", state), state);
  assert.equal(sampleStateOf("1", "other"), "signed-in");
});
