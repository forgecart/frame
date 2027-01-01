import type { Page } from "@playwright/test";

import { startApp } from "../../../tools/start-app.ts";
import { expect, test } from "./dashboard-test.ts";

/** The browser of `page` asks for the sample data in this state from here on. */
async function become(page: Page, state: string, baseURL = "") {
  await page
    .context()
    .addCookies([{ name: "frame-sample", value: state, url: baseURL }]);
}

/** Opens `address` and says how many times the browser was sent on, where it ended and with which status. */
async function open(page: Page, address: string) {
  const answer = await page.goto(address);
  let redirects = 0;
  let request = answer?.request().redirectedFrom();
  while (request) {
    redirects += 1;
    request = request.redirectedFrom();
  }
  const { pathname, search } = new URL(page.url());
  return { redirects, ended: pathname + search, status: answer?.status() };
}

test("DFND-0077 the person stays on the page and signed in when the engine cannot be reached", async ({
  page,
  baseURL,
}) => {
  await become(page, "no-answer", baseURL);
  expect(await open(page, "/dashboard")).toEqual({
    redirects: 0,
    ended: "/dashboard",
    status: 200,
  });
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  const [cookie] = await page.context().cookies();
  expect(cookie.value).toBe("no-answer");
});

test("DFND-0082 whoever is not signed in and opens a page is led to sign in, and the address says which page they wanted", async ({
  page,
  baseURL,
}) => {
  for (const state of ["signed-out", "refused"]) {
    await become(page, state, baseURL);
    for (const [asked, wanted] of [
      ["/dashboard", "%2Fdashboard"],
      [
        "/dashboard?page=2&tag=a&tag=b",
        "%2Fdashboard%3Fpage%3D2%26tag%3Da%26tag%3Db",
      ],
      ["/dashboard/a%20b", "%2Fdashboard%2Fa%2520b"],
    ]) {
      const { ended } = await open(page, asked);
      expect(ended, `${state} ${asked}`).toBe(
        `/_forgecart/sign-in?return=${wanted}`,
      );
    }
  }
});

test("DFND-0216 a person who is not signed in gets from a page of the dashboard to /_forgecart/sign-in by one redirect, and an address outside of /dashboard that no page has answers 404 and leads nowhere", async ({
  page,
  baseURL,
}) => {
  await become(page, "signed-out", baseURL);
  for (const [address, wanted] of [
    ["/dashboard", "%2Fdashboard"],
    ["/dashboard/nobody/knows", "%2Fdashboard%2Fnobody%2Fknows"],
  ]) {
    const { redirects, ended } = await open(page, address);
    expect(redirects, address).toBe(1);
    expect(ended, address).toBe(`/_forgecart/sign-in?return=${wanted}`);
  }
  for (const state of ["signed-out", "signed-in"]) {
    await become(page, state, baseURL);
    expect(await open(page, "/nobody/knows"), state).toEqual({
      redirects: 0,
      ended: "/nobody/knows",
      status: 404,
    });
  }
});

test("DFND-0222 the dashboard has no page to sign in with, and its first address leads to /dashboard", async ({
  page,
  baseURL,
}) => {
  for (const state of ["signed-out", "signed-in"]) {
    await become(page, state, baseURL);
    for (const address of [
      "/login",
      "/sign-in",
      "/onboarding/profile",
      "/onboarding/shop",
    ])
      expect(await open(page, address), `${state} ${address}`).toEqual({
        redirects: 0,
        ended: address,
        status: 404,
      });
    // Only the first step: whoever is not signed in is sent on from /dashboard.
    const first = await page.request.get("/", { maxRedirects: 0 });
    expect(first.status(), state).toBe(307);
    expect(first.headers()["location"], state).toBe("/dashboard");
  }
  expect(await open(page, "/")).toEqual({
    redirects: 1,
    ended: "/dashboard",
    status: 200,
  });
});

test("DFND-0099 two people ask one running server at the same moment, 50 times, and each answer holds the name of its own person and shop alone", async ({
  request,
}) => {
  const people = [
    {
      state: "signed-in",
      words: ["mira@shop.example", "Mira", "Sample", "blue-cups", "Blue Cups"],
    },
    {
      state: "second-person",
      words: [
        "joon@shop.example",
        "Joon",
        "Example",
        "red-plates",
        "Red Plates",
      ],
    },
  ];
  for (let round = 0; round < 50; round += 1) {
    const pages = await Promise.all(
      people.map(async ({ state }) => {
        const headers = { cookie: `frame-sample=${state}` };
        const answer = await request.get("/dashboard", { headers });
        // Nothing between the server and the person may keep the page for the next one.
        expect(answer.headers()["cache-control"]).toContain("no-store");
        return answer.text();
      }),
    );
    for (const [index, { words }] of people.entries()) {
      const others = people[1 - index].words;
      for (const word of words) expect(pages[index]).toContain(word);
      for (const word of others) expect(pages[index]).not.toContain(word);
    }
  }
});

test("DFND-0102 after signing out nothing of the person is left in the browser's storage", async ({
  page,
}) => {
  /** All that this browser keeps, but the cookie with the state of the sample. */
  const kept = async () => {
    const storage = await page.evaluate(async () => ({
      local: { ...localStorage },
      session: { ...sessionStorage },
      databases: await indexedDB.databases(),
      caches: await caches.keys(),
    }));
    const cookies = await page.context().cookies();
    return {
      ...storage,
      cookies: cookies.filter(({ name }) => name !== "frame-sample"),
    };
  };
  const nothing = {
    local: {},
    session: {},
    databases: [],
    caches: [],
    cookies: [],
  };

  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  expect(await page.content()).toContain("mira@shop.example");
  expect(await kept(), "signed in").toEqual({
    ...nothing,
    local: { "fc-store-name": "shop-1 Blue Cups" },
  });

  await page.goto("/parts/open-shop/tried");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/_forgecart/sign-out");
  await page.waitForLoadState("networkidle");
  expect(await page.content()).not.toContain("mira@shop.example");
  expect(await kept(), "signed out").toEqual(nothing);
});

test("a dashboard that was started without sample data shows nobody any, whatever the browser asks for", async ({
  request,
}) => {
  const real = await startApp("dashboard");
  try {
    for (const state of ["signed-in", "second-person", "no-answer"]) {
      const answer = await request.get(`${real.address}/dashboard`, {
        headers: { cookie: `frame-sample=${state}` },
      });
      expect(answer.status(), state).toBe(500);
      expect(await answer.text(), state).not.toContain("shop.example");
    }
  } finally {
    real.stop();
  }
});
