import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { loadFailureTextOf, textOf } from "./error-message.service.ts";

test("DFND-0011 a fault reads its own text, or its code in small letters, and an error that is no fault the general sentence", () => {
  const code = "SHOP_NAME_TAKEN";
  assert.equal(
    textOf(
      new DataFault({ code, kind: "said-no", text: "Another shop has it." }),
    ),
    "Another shop has it.",
  );
  assert.equal(
    textOf(new DataFault({ code, kind: "said-no" })),
    "shop name taken",
  );
  assert.equal(
    textOf(new DataFault({ code, kind: "refused", text: code })),
    "shop name taken",
  );
  for (const error of [new Error("x is undefined"), "x is undefined", null]) {
    assert.equal(
      textOf(error),
      "An unexpected error occurred. Please try again.",
    );
  }
});

test("DFND-0012 a page that nobody answered says to check the connection, and with any other answer what the answer said", () => {
  const connection = "Check your connection, then try again.";
  assert.equal(
    loadFailureTextOf(
      new DataFault({
        code: "UNAVAILABLE",
        kind: "no-answer",
        text: "websocket timeout",
      }),
    ),
    connection,
  );
  assert.equal(
    loadFailureTextOf(new TypeError("terminated by the other side")),
    connection,
  );
  assert.equal(
    loadFailureTextOf(
      new DataFault({
        code: "SHOP_CLOSED",
        kind: "said-no",
        text: "This shop is closed.",
      }),
    ),
    "This shop is closed.",
  );
});

test("DCAL-0050 a failed call reads today's sentence, and never a code of the engine", () => {
  const read = (code: string, text?: string) =>
    textOf(new DataFault({ code, kind: "said-no", text }));
  const notAllowed = "You do not have permission to perform this action.";
  const unexpected = "An unexpected error occurred. Please try again.";
  for (const [code, sentence] of [
    ["identity.unauthenticated", "Please log in to continue."],
    ["identity.denied", notAllowed],
    ["identity.not_a_member", notAllowed],
    ["identity.our_address_only", notAllowed],
    ["identity.people_only", notAllowed],
    ["api.too_many_calls", unexpected],
    ["sdk.input_invalid", unexpected],
    ["tenancy.example_code", unexpected],
  ] as const) {
    assert.equal(read(code), sentence, code);
  }
  assert.equal(
    read("tenancy.example_code", "Another shop has it."),
    "Another shop has it.",
  );
  assert.equal(
    textOf(new DataFault({ code: "tenancy.example_code", kind: "no-answer" })),
    "Check your connection, then try again.",
  );
});
