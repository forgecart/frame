import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { classifySessionCheckFailure } from "./session-check.util.ts";

test("DFND-0092 the kind refused ends the session, whatever its code", () => {
  for (const code of ["unauthenticated", "permission_denied", "not_found"])
    assert.equal(
      classifySessionCheckFailure(new DataFault({ code, kind: "refused" })),
      "REFUSED",
    );
});

test("DFND-0093 an answer that came too late is no verdict", () => {
  const late = new DataFault({ code: "deadline_exceeded", kind: "no-answer" });
  assert.equal(classifySessionCheckFailure(late), "UNCONFIRMED");
});

test("DFND-0090 a fault without a code is no verdict", () => {
  for (const fault of [
    new DataFault({ code: "", kind: "no-answer" }),
    new TypeError("fetch failed"),
    undefined,
  ])
    assert.equal(classifySessionCheckFailure(fault), "UNCONFIRMED");
});

test("DFND-0091 an answer with another code is no refusal of the session", () => {
  // The code alone says nothing: a call can be refused to a person who is well signed in.
  for (const code of ["internal", "permission_denied"])
    assert.equal(
      classifySessionCheckFailure(new DataFault({ code, kind: "said-no" })),
      "UNCONFIRMED",
    );
});
