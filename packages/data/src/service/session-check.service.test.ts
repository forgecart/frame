import assert from "node:assert/strict";
import { test } from "node:test";

import { DataFault } from "../fault.ts";
import { personServices } from "../person/person-services.ts";
import type { Session } from "../person/person.ts";
import { sampleData } from "../sample-data.ts";

const SESSION: Session = { id: "session-1", emailAddress: "mira@shop.example" };
const refused = new DataFault({ code: "unauthenticated", kind: "refused" });
const noAnswer = new DataFault({ code: "unavailable", kind: "no-answer" });

/** A page whose reads of the session are answered by the test, the oldest read first. */
function pageOf() {
  const answers: PromiseWithResolvers<Session | null>[] = [];
  const visited: string[] = [];
  const data = sampleData("signed-in");
  const { sessionCheck } = personServices(
    {
      ...data,
      signIn: {
        ...data.signIn,
        read() {
          const answer = Promise.withResolvers<Session | null>();
          answers.push(answer);
          return answer.promise;
        },
      },
    },
    (address) => visited.push(address),
  );
  return { check: sessionCheck.getState, answers, visited };
}

test("DFND-0087 without a verdict the notice comes and the page opens all the same", async () => {
  const { check, answers, visited } = pageOf();
  const running = check().check("/dashboard");
  answers[0].reject(noAnswer);
  assert.equal(await running, true);
  assert.equal(check().unconfirmed, true);
  assert.deepEqual(visited, []);
});

test("DFND-0086 the notice goes when a later check holds", async () => {
  const { check, answers } = pageOf();
  const first = check().check();
  answers[0].reject(noAnswer);
  await first;
  const second = check().check();
  answers[1].resolve(SESSION);
  assert.equal(await second, true);
  assert.equal(check().unconfirmed, false);
});

test("DFND-0089 a refused session leads to the page to sign in, and no notice comes", async () => {
  const { check, answers, visited } = pageOf();
  const refusal = check().check("/dashboard/products?page=2");
  answers[0].reject(refused);
  assert.equal(await refusal, false);
  const nobody = check().check();
  answers[1].resolve(null);
  assert.equal(await nobody, false);
  assert.equal(check().unconfirmed, false);
  assert.deepEqual(visited, [
    "/_forgecart/sign-in?return=%2Fdashboard%2Fproducts%3Fpage%3D2",
    "/_forgecart/sign-in",
  ]);
});

test("DFND-0088 a check says that it runs until it has its answer", async () => {
  const { check, answers } = pageOf();
  assert.equal(check().checking, false);
  const running = check().check();
  assert.equal(check().checking, true);
  answers[0].resolve(SESSION);
  await running;
  assert.equal(check().checking, false);
});

test("DFND-0085 an older check that answers late neither raises nor lowers the notice", async () => {
  const { check, answers } = pageOf();
  const older = check().check();
  const newer = check().check();
  answers[1].resolve(SESSION);
  await newer;
  answers[0].reject(noAnswer);
  assert.equal(await older, true);
  assert.equal(check().unconfirmed, false);
  assert.equal(check().checking, false);

  const early = check().check();
  const late = check().check();
  answers[3].reject(noAnswer);
  await late;
  answers[2].resolve(SESSION);
  await early;
  assert.equal(check().unconfirmed, true);
});
