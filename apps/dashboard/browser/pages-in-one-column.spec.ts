import type { Page } from "@playwright/test";

import { startApp } from "../../../tools/start-app.ts";
import { expect, test } from "./dashboard-test.ts";

const FIRST = "/dashboard/samples/first";
const SECOND = "/dashboard/samples/second/cups";
const THIRD = "/dashboard/samples/third";

/** One open page in the column. */
function opened(page: Page, title: string) {
  const box = page.getByRole("article", { name: title });
  return {
    box,
    notes: box.getByLabel("Notes"),
    /** The made-up data that the page shows. */
    data: box.locator("section li"),
    /** The address that the page itself knows. */
    address: box.getByTestId("page-header-meta"),
    press: (link: string) => box.getByRole("link", { name: link }).click(),
    choose: (button: string) =>
      box.getByRole("button", { name: button }).click(),
  };
}

/** Opens an address, once the browser has taken the page over. A link that is pressed before that loads the next page anew, and a button does nothing. */
async function start(page: Page, address: string) {
  await page.goto(address);
  await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
}

/** Opens the first page and from it the second and the third. Each gets words of its own. */
async function openThree(page: Page, address = FIRST) {
  await start(page, address);
  const first = opened(page, "First page");
  const second = opened(page, "Second page");
  const third = opened(page, "Third page");
  await first.notes.fill("words of the first");
  await first.press("Second page");
  await second.notes.fill("words of the second");
  await second.press("Third page");
  await third.notes.fill("words of the third");
  return { first, second, third };
}

/** The titles of the open pages, from the top to the foot. */
function titles(page: Page) {
  return page
    .getByRole("article")
    .evaluateAll((boxes) => boxes.map((box) => box.ariaLabel));
}

/** What the browser asks this computer for from now on: the kind of it and where. */
function requestsOf(page: Page): string[] {
  const asked: string[] = [];
  page.on("request", (request) => {
    const { hostname, pathname } = new URL(request.url());
    if (hostname !== "127.0.0.1") return;
    asked.push(`${request.resourceType()} ${pathname}`);
  });
  return asked;
}

/** Next.js asks the server for the page once more, as after a broken file was mended, and has drawn the answer. */
async function readAgain(page: Page) {
  await page.evaluate(async () => {
    const before = window.history.state;
    Object(window).next.router.refresh();
    // It writes the entry anew at the moment it draws what it got.
    while (window.history.state === before)
      await new Promise((done) => requestAnimationFrame(done));
  });
}

/** Everything the page complains of. */
function faultsOf(page: Page): string[] {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (said) => {
    if (said.type() === "error") faults.push(said.text());
  });
  return faults;
}

test("DFRM-0027 three pages stand in the column, each with its own address, its own query and its own data; a change of one leaves the other two as they are", async ({
  page,
}) => {
  const { first, second, third } = await openThree(
    page,
    `${FIRST}?colour=blue`,
  );
  await expect(page).toHaveURL(THIRD);
  expect(await titles(page)).toEqual([
    "First page",
    "Second page",
    "Third page",
  ]);
  await expect(first.address).toContainText(`${FIRST}?colour=blue`);
  await expect(second.address).toContainText(SECOND);
  await expect(third.address).toContainText(THIRD);
  await expect(first.data).toHaveText(["Large cup", "Small cup"]);
  await expect(second.data).toHaveText(["Cup on the left", "Cup on the right"]);
  await expect(third.data).toHaveText(["Deep bowl", "Flat bowl"]);

  // The browser shows the address of the third, so the one of the first changes in the first alone.
  await first.choose("Red");
  await expect(first.address).toContainText(`${FIRST}?colour=red`);
  await expect(first.data).toHaveText(["Tea cup"]);
  await second.press("Plates");
  await expect(second.data).toHaveText(["Plate on top", "Plate below"]);
  await expect(page).toHaveURL(THIRD);
  await expect(third.address).toContainText(THIRD);
  await expect(third.data).toHaveText(["Deep bowl", "Flat bowl"]);
  await expect(first.data).toHaveText(["Tea cup"]);
  await expect(first.notes).toHaveValue("words of the first");
  await expect(second.notes).toHaveValue("words of the second");
  await expect(third.notes).toHaveValue("words of the third");
});

test("DFRM-0028 Back and Forward go through the three pages in the order in which they were opened, and the address is the one of the page at each step", async ({
  page,
}) => {
  const { first, second, third } = await openThree(page);
  const isAt = async (one: typeof first, address: string) => {
    await expect(page).toHaveURL(address);
    await expect(one.box).toHaveAttribute("data-stream-turn-address");
    await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  };
  await isAt(third, THIRD);
  await page.goBack();
  await isAt(second, SECOND);
  await page.goBack();
  await isAt(first, FIRST);
  await page.goForward();
  await isAt(second, SECOND);
  await page.goForward();
  await isAt(third, THIRD);

  expect(await titles(page)).toEqual([
    "First page",
    "Second page",
    "Third page",
  ]);
  await expect(first.notes).toHaveValue("words of the first");
  await expect(second.notes).toHaveValue("words of the second");
  await expect(third.notes).toHaveValue("words of the third");
});

test("when Next.js reads the page again, every open page stays with its words", async ({
  page,
}) => {
  const { first, second, third } = await openThree(page);
  await expect(third.data).toHaveCount(2);
  await page.waitForLoadState("networkidle");
  const asked = requestsOf(page);
  await readAgain(page);
  await readAgain(page);

  expect(await titles(page)).toEqual([
    "First page",
    "Second page",
    "Third page",
  ]);
  await expect(first.notes).toHaveValue("words of the first");
  await expect(second.notes).toHaveValue("words of the second");
  await expect(third.notes).toHaveValue("words of the third");
  expect(asked).toEqual([`fetch ${THIRD}`, `fetch ${THIRD}`]);
});

test("after Next.js read the page again, Back and Forward lead to the same pages", async ({
  page,
}) => {
  const { first, second, third } = await openThree(page);
  await expect(third.data).toHaveCount(2);
  await page.waitForLoadState("networkidle");
  const asked = requestsOf(page);
  await readAgain(page);
  await readAgain(page);

  const isAt = async (one: typeof first, address: string) => {
    await expect(page).toHaveURL(address);
    await expect(one.box).toHaveAttribute("data-stream-turn-address");
    await expect(page.locator("[data-stream-turn-address]")).toHaveCount(1);
  };
  await page.goBack();
  await isAt(second, SECOND);
  await page.goBack();
  await isAt(first, FIRST);
  await page.goForward();
  await isAt(second, SECOND);
  await page.goForward();
  await isAt(third, THIRD);

  await expect(first.notes).toHaveValue("words of the first");
  await expect(second.notes).toHaveValue("words of the second");
  await expect(third.notes).toHaveValue("words of the third");
  expect(asked).toEqual([`fetch ${THIRD}`, `fetch ${THIRD}`]);
});

test("Back to an entry from before a reload opens its page at the foot, asks for the code of the page alone, and the page above keeps its words", async ({
  page,
}) => {
  await openThree(page);
  await page.reload();
  const third = opened(page, "Third page");
  await expect(third.box).toHaveAttribute("data-stream-turn-address");
  await third.notes.fill("words after the reload");

  const asked = requestsOf(page);
  await page.goBack();
  await expect(page).toHaveURL(SECOND);
  await expect(opened(page, "Second page").notes).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(opened(page, "First page").notes).toBeVisible();
  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL(THIRD);
  await expect(third.box).toHaveAttribute("data-stream-turn-address");
  expect(await titles(page)).toEqual([
    "Third page",
    "Second page",
    "First page",
  ]);
  await expect(third.notes).toHaveValue("words after the reload");
  await page.waitForLoadState("networkidle");
  for (const one of asked)
    expect(one).toMatch(/^script \/_next\/static\/chunks\//);
});

test("DFRM-0029 a reload opens the page the address names, drawn by the server, and the same page is not drawn a second time by the browser", async ({
  page,
}) => {
  const faults = faultsOf(page);
  await openThree(page);
  const sent = await (await page.request.get(THIRD)).text();
  expect(sent).toContain(">Third page</h1>");
  expect(sent).toContain("Deep bowl");

  // The code of the page comes late: what the server drew has to wait for it, and not to go.
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const file = new URL(route.request().url()).pathname;
    if (!sent.includes(file)) await held;
    await route.continue();
  });
  const late = page.waitForRequest(
    (request) =>
      request.url().endsWith(".js") &&
      !sent.includes(new URL(request.url()).pathname),
  );
  await page.reload({ waitUntil: "commit" });
  await late;
  const third = opened(page, "Third page");
  const title = third.box.getByRole("heading", { name: "Third page" });
  await expect(title).toBeVisible();
  const drawn = await title.elementHandle();
  await third.notes.fill("words before the code");
  await expect(third.box).toHaveAttribute("data-stream-turn", "");

  letGo();
  await expect(third.box).toHaveAttribute("data-stream-turn", /\.1$/);
  expect(await title.evaluate((now, before) => now === before, drawn)).toBe(
    true,
  );
  await expect(third.notes).toHaveValue("words before the code");
  expect(await titles(page)).toEqual(["Third page"]);
  await expect(page).toHaveURL(THIRD);
  expect(faults).toEqual([]);
});

test("Back while a page is still on its way leads to the page before it, and the other one comes all the same", async ({
  page,
}) => {
  await start(page, FIRST);
  const first = opened(page, "First page");
  await first.notes.fill("words of the first");
  await first.press("Third page");
  await expect(page).toHaveURL(THIRD);
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(page.locator("article[aria-busy]")).toHaveCount(1);
  await expect(first.box).toHaveAttribute("data-stream-turn-address");

  await expect(opened(page, "Third page").data).toHaveCount(2);
  await expect(page).toHaveURL(FIRST);
  await expect(first.notes).toHaveValue("words of the first");
  await page.goForward();
  await expect(page).toHaveURL(THIRD);
  expect(await titles(page)).toEqual(["First page", "Third page"]);
});

test("of two pages with one address Back finds the older one, and a change in one leaves the other as it is", async ({
  page,
}) => {
  await start(page, FIRST);
  await opened(page, "First page").press("Second page");
  await opened(page, "Second page").press("First page");
  const both = page.getByRole("article", { name: "First page" });
  const lines = (at: number) => both.nth(at).locator("section li");
  await expect(lines(1)).toHaveCount(3);
  await expect(both.nth(1)).toHaveAttribute("data-stream-turn-address");

  await page.goBack();
  await expect(page).toHaveURL(SECOND);
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(both.nth(0)).toHaveAttribute("data-stream-turn-address");
  await both.nth(0).getByRole("button", { name: "Red" }).click();
  await expect(lines(0)).toHaveText(["Tea cup"]);
  await expect(lines(1)).toHaveCount(3);
  await expect(both).toHaveCount(2);
});

test("an entry that the browser wrote for a place in the page is the page's own, and Back takes the place away again", async ({
  page,
}) => {
  await start(page, FIRST);
  // While the page still loads, Next.js writes its address once more and takes the place away.
  await page.waitForLoadState("networkidle");
  const first = opened(page, "First page");
  await first.notes.fill("words of the first");
  const asked = requestsOf(page);
  await page.evaluate(() => {
    window.location.hash = "cups";
  });
  await expect(first.address).toContainText(`${FIRST}#cups`);
  await first.press("Second page");
  await expect(page).toHaveURL(SECOND);
  await expect(opened(page, "Second page").data).toHaveCount(2);
  await page.goBack();
  await expect(page).toHaveURL(`${FIRST}#cups`);
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(first.address).not.toContainText("#");
  await expect(first.notes).toHaveValue("words of the first");
  expect(await titles(page)).toEqual(["First page", "Second page"]);
  for (const one of asked)
    expect(one).toMatch(/^script \/_next\/static\/chunks\//);
});

test("on the way back from another site no box holds what was typed into another page", async ({
  page,
}) => {
  const { third } = await openThree(page);
  await third.press("All parts");
  await expect(page).toHaveURL("/parts");
  await page.goBack();
  await expect(page).toHaveURL(THIRD);
  await expect(third.box).toHaveAttribute("data-stream-turn", /\.1$/);
  // The browser puts the words in when all of the page has come.
  await page.waitForLoadState("networkidle");
  expect(await titles(page)).toEqual(["Third page"]);
  await expect(third.notes).toHaveValue("");
});

test("DFRM-0030 moving between open pages asks the server for nothing, and opening a new one asks only for its component and its data", async ({
  page,
}) => {
  await start(page, FIRST);
  await page.waitForLoadState("networkidle");
  const asked = requestsOf(page);
  const first = opened(page, "First page");
  const second = opened(page, "Second page");

  // The data of a sample page is made up in the browser, so its code is all it asks for.
  await first.press("Second page");
  await expect(second.data).toHaveCount(2);
  await page.waitForLoadState("networkidle");
  expect(asked.length).toBeGreaterThan(0);
  for (const one of asked)
    expect(one).toMatch(/^script \/_next\/static\/chunks\//);

  asked.length = 0;
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await page.goForward();
  await expect(page).toHaveURL(SECOND);
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  // The page at the foot, asked for from an older one, is gone to.
  await first.press("Second page");
  await expect(page).toHaveURL(SECOND);
  // A page that was open once is opened a second time.
  await second.press("First page");
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page).toHaveURL(FIRST);
  await expect(first.data).toHaveCount(6);
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
});

test("DFRM-0031 a page that writes a filter into its query changes the address without a new turn, and Back takes the filter away again", async ({
  page,
}) => {
  await start(page, FIRST);
  const first = opened(page, "First page");
  await first.notes.fill("words of the first");
  await first.choose("Red");
  await expect(page).toHaveURL(`${FIRST}?colour=red`);
  await expect(first.data).toHaveText(["Tea cup"]);
  await first.choose("Blue");
  await expect(page).toHaveURL(`${FIRST}?colour=blue`);
  await expect(first.data).toHaveText(["Large cup", "Small cup"]);

  await page.goBack();
  await expect(page).toHaveURL(`${FIRST}?colour=red`);
  await expect(first.data).toHaveText(["Tea cup"]);
  await page.goBack();
  await expect(page).toHaveURL(FIRST);
  await expect(first.data).toHaveCount(3);
  await page.goForward();
  await expect(first.data).toHaveText(["Tea cup"]);
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(first.notes).toHaveValue("words of the first");
});

test("DFRM-0032 another pane swaps the inner page, and the outer one keeps what was typed into it", async ({
  page,
}) => {
  await start(page, SECOND);
  const second = opened(page, "Second page");
  await second.notes.fill("words of the second");
  await second.press("Plates");
  await expect(page).toHaveURL("/dashboard/samples/second/plates");
  await expect(second.data).toHaveText(["Plate on top", "Plate below"]);
  await expect(second.notes).toHaveValue("words of the second");

  await page.goBack();
  await expect(page).toHaveURL(SECOND);
  await expect(second.data).toHaveText(["Cup on the left", "Cup on the right"]);
  await expect(second.notes).toHaveValue("words of the second");
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("a page that gives its place to another one is gone, the other one stands there, and the browser's entry is only changed when it is that page's own", async ({
  page,
}) => {
  await start(page, FIRST);
  const first = opened(page, "First page");
  await first.press("Second page");
  await expect(page).toHaveURL(SECOND);
  await first.choose("Give this place to the third page");
  await expect(opened(page, "Third page").data).toHaveCount(2);
  expect(await titles(page)).toEqual(["Third page", "Second page"]);
  await expect(page).toHaveURL(SECOND);

  await opened(page, "Second page").press("First page");
  await expect(page).toHaveURL(FIRST);
  await first.choose("Give this place to the third page");
  await expect(page).toHaveURL(THIRD);
  await expect(opened(page, "Third page").data).toHaveCount(4);
  expect(await titles(page)).toEqual([
    "Third page",
    "Second page",
    "Third page",
  ]);
  await page.goBack();
  await expect(page).toHaveURL(SECOND);
  await expect(page.getByRole("article")).toHaveCount(3);
});

test("DFRM-0033 a link that is pressed with the control key, with the middle button, or that leads outside of `/dashboard` is left to the browser", async ({
  page,
  context,
}) => {
  await start(page, FIRST);
  const first = opened(page, "First page");
  const link = first.box.getByRole("link", { name: "Second page" });
  for (const press of [
    { modifiers: ["Control" as const] },
    { button: "middle" as const },
  ]) {
    const opening = context.waitForEvent("page");
    await link.click(press);
    const other = await opening;
    await expect(other).toHaveURL(SECOND);
    // A new tab has its address before it has its page.
    await expect.poll(() => titles(other)).toEqual(["Second page"]);
    await other.close();
  }
  await expect(page).toHaveURL(FIRST);
  expect(await titles(page)).toEqual(["First page"]);

  const asked = requestsOf(page);
  await first.press("All parts");
  await expect(page).toHaveURL("/parts");
  expect(asked[0]).toBe("document /parts");
});

test("DFRM-0034 a component that cannot be fetched gives a failed state in its own turn, and a second try draws it", async ({
  page,
}) => {
  await start(page, FIRST);
  await page.waitForLoadState("networkidle");
  const first = opened(page, "First page");
  await first.notes.fill("words of the first");
  await page.route("**/_next/static/chunks/*.js", (route) => route.abort());
  await first.press("Third page");

  const failed = page.getByRole("article").filter({
    has: page.getByText("This page couldn't be opened."),
  });
  await expect(failed).toBeVisible();
  await expect(page).toHaveURL(THIRD);
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(first.notes).toHaveValue("words of the first");

  // The second try fails as well, and the third one does not.
  await failed.getByRole("button", { name: "Try again" }).click();
  await expect(failed).toHaveCount(0);
  await expect(failed).toBeVisible();
  await page.unroute("**/_next/static/chunks/*.js");
  await failed.getByRole("button", { name: "Try again" }).click();
  await expect(opened(page, "Third page").data).toHaveText([
    "Deep bowl",
    "Flat bowl",
  ]);
  await expect(failed).toHaveCount(0);
  await expect(first.notes).toHaveValue("words of the first");
});

test("a page with a mistake in it says so in its own place, opened or drawn by the server, and the pages around it keep their words", async ({
  page,
}) => {
  const { first, second, third } = await openThree(page);
  const failed = page.getByRole("article").filter({
    has: page.getByText("This page couldn't be opened."),
  });
  await first.choose("With a mistake");
  await expect(failed).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(second.notes).toHaveValue("words of the second");
  await expect(third.notes).toHaveValue("words of the third");
  // The mistake is still there at the second try.
  await failed.getByRole("button", { name: "Try again" }).click();
  await expect(failed).toBeVisible();
  await expect(third.notes).toHaveValue("words of the third");

  const answer = await page.goto(`${FIRST}?mistake=1`);
  expect(answer?.status()).toBe(200);
  await expect(failed).toBeVisible();
});

test("a dashboard that was started without the sheet of the parts has no sample pages", async ({
  request,
}) => {
  const real = await startApp("dashboard", { FRAME_SAMPLE_DATA: "1" });
  try {
    for (const address of [FIRST, SECOND, THIRD]) {
      const answer = await request.get(`${real.address}${address}`, {
        maxRedirects: 0,
      });
      expect(answer.status(), address).toBe(307);
      expect(answer.headers()["location"], address).toBe("/dashboard");
    }
  } finally {
    real.stop();
  }
});
