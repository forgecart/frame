import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "@frame/data/fault.ts";

import { untoldOf } from "./error-message.service.ts";

const session = { id: "session-1", emailAddress: "mira@shop.example" };

test("DCAL-0053 a failed call that nobody took has words, and a mistake of the program has none", () => {
  const fault = new DataFault({
    code: "tenancy.example_code",
    kind: "said-no",
    text: "Another shop has it.",
  });
  assert.equal(untoldOf(fault, session), "Another shop has it.");
  for (const mistake of [new Error("No."), "No.", undefined]) {
    assert.equal(untoldOf(mistake, session), null);
  }
});

test("a refused sign-in is told while somebody is signed in, and no more once they have signed out", () => {
  const refused = new DataFault({
    code: "identity.unauthenticated",
    kind: "refused",
  });
  assert.equal(untoldOf(refused, session), "Please log in to continue.");
  assert.equal(untoldOf(refused, null), null);

  const silent = new DataFault({ code: "unavailable", kind: "no-answer" });
  assert.equal(
    untoldOf(silent, null),
    "Check your connection, then try again.",
  );
});
