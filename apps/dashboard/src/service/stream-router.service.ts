"use client";

import {
  createContext,
  createElement,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import type { StoreApi } from "zustand";

import { useOpenShop } from "@frame/data/person/person-provider.ts";
import type { ShellLayout } from "@frame/ui/type/stream/shell-layout.types.ts";

import type {
  StreamNavigation,
  StreamVerdict,
} from "../type/stream/stream.types.ts";
import { landingVerdict } from "../util/stream/stream-classify.ts";
import { turnStampOf, withTurnStamp } from "../util/stream/stream-nav-state.ts";
import { pageFactsOf } from "../util/stream/stream-route-facts.ts";
import { urlPath } from "../util/stream/stream-url.ts";
import { askedLayout, useStreamLayout } from "./stream-layout.service.ts";
import { takeInTurn } from "./stream-turn-navigation.service.ts";
import {
  useTurnOutlet,
  type StreamTurnOutlet,
} from "./stream-turn-outlet.service.ts";
import { useStreamStore, type StreamStore } from "./stream.service.ts";

/** The first address of the dashboard. One below it that no page has leads there, here as on the server. */
const HOME = "/dashboard";

/**
 * Safari stops a page that writes its history 100 times in 10 seconds, and Next.js
 * writes once more for each address it hears. Stopped there, it takes the whole
 * dashboard off the screen. So it hears this many, which is half of them, and the
 * rest is written past it: a page that writes each letter of a search into its query.
 */
const HEARD = { most: 40, within: 12_000 };

/** What the browser gives to the router. */
export type StreamBrowser = Pick<
  Window,
  | "document"
  | "history"
  | "location"
  | "addEventListener"
  | "removeEventListener"
>;

/** What the router reads of the frame around it. */
export interface StreamSurroundings {
  /** The open shop — what a conversation belongs to. */
  readonly scope: string;
  readonly layout: ShellLayout;
}

export interface StreamGoing {
  /** The browser's entry is the new page's: Back does not lead to the old one. */
  readonly replace?: boolean;
  /** An assistant's answer opens the page. */
  readonly answer?: boolean;
  /** The turn whose page asks; none for the menu, the bar and all else around the column. */
  readonly from?: string | null;
}

/**
 * THE STREAM'S ROUTER — reads every move to another address and tells the store
 * what it does to the conversation.
 *
 * One page of Next.js answers `/dashboard` and every address below it. The server
 * draws the page that the address names, and from then on the browser is in
 * charge: a press on a link, a page that goes somewhere and Back and Forward all
 * come here, and the router of Next.js never moves. So nothing of a page that
 * stands is drawn anew, and the server is not asked for it. `refresh()` of
 * `useRouter()` may be called and keeps every page: the column stands in the
 * layout, and Next.js draws only the page in it anew. Nobody calls `push()` or
 * `replace()` while the frame stands: they change the address without telling the
 * column, which would go on showing the page it stood on.
 *
 * Every history entry a turn lands on is stamped with that turn's id, which is
 * how Back and Forward find the turn again instead of opening the page anew.
 *
 * Next.js keeps things of its own in the entries. It gets its own copy of the
 * address, so that it does not write an old one into the bar when it reads the
 * page again, and every entry this window stands on has what Next.js keeps of
 * THIS window: an entry from before a reload has that of another one.
 */
export interface StreamRouter {
  /** Tells the router what stands around it now. */
  follow(surroundings: StreamSurroundings): void;
  /**
   * The shell arrived: the conversation starts at once, on the page the browser
   * shows. One the last shell left in the same store goes on instead, and that
   * page takes its place in it. Returns the function the shell calls when it leaves.
   */
  arm(): () => void;
  /**
   * Next.js may have written the browser's entry anew, which it does when it reads
   * the page again. The stamp is gone then, and what Next.js keeps of this window is
   * another thing than before. The entry gets its stamp back, and the next ones get
   * what Next.js keeps now: given the old one, it waits for a piece that never comes.
   */
  takeOver(): void;
  /** Goes to `url`; `false` when a page that was asked stays, or another navigation took over. */
  go(url: string, going?: StreamGoing): Promise<boolean>;
  /**
   * A page of turn `turnId` became another URL's WITHOUT a navigation — a
   * create form whose record now exists. The turn takes that URL, its page
   * untouched, so a later remount draws the record. The browser's entry is
   * rewritten only when it is this turn's.
   */
  adoptUrl(turnId: string, url: string): void;
  /**
   * The layout is about to change: the browser goes to the page the conversation
   * shows, so the other layout opens that one and not the one opened last. The
   * page opened last keeps its entry, and Back still leads to it.
   */
  standOnView(): Promise<void>;
}

export function createStreamRouter(
  { getState }: Pick<StoreApi<StreamStore>, "getState">,
  outlet: Pick<StreamTurnOutlet, "recognise">,
  browser: () => StreamBrowser = () => window,
): StreamRouter {
  let around: StreamSurroundings = { scope: "", layout: "stream" };
  let armed: object | null = null;
  /** The number of the newest navigation: an older one that still waits has lost its turn. */
  let latest = 0;
  /** What the entry on the screen carries, with all that Next.js keeps of this window. */
  let own: unknown = null;
  /** When Next.js heard an address of late. */
  let heard: number[] = [];

  /** The address the browser shows. */
  function shown(): string {
    const { pathname, search, hash } = browser().location;
    return `${pathname}${search}${hash}`;
  }

  /** Next.js may hear one more address now. */
  function mayHear(): boolean {
    const now = performance.now();
    heard = heard.filter((at) => now - at < HEARD.within);
    if (heard.length >= HEARD.most) return false;
    heard.push(now);
    return true;
  }

  /** The browser's entry shows `url` and belongs to `turnId`: the current one, or with `pushState` a new one. */
  function stamp(
    url: string,
    turnId: string | null,
    how: "pushState" | "replaceState" = "replaceState",
  ): void {
    const { history } = browser();
    // Next.js puts its own things in and takes the address over, but only from a state without them.
    const state = mayHear() ? null : own;
    history[how](
      turnId === null ? state : withTurnStamp(state, turnId),
      "",
      url,
    );
    own = history.state;
  }

  /** The page on the screen goes, in the classic layout, which shows one page alone: it is asked first. */
  async function mayLeave(
    url: string,
    verdict: StreamVerdict,
  ): Promise<boolean> {
    const { mounted, pageOf, confirmLeavePage } = getState();
    if (around.layout === "stream" || verdict.kind === "none") return true;
    const open = mounted === null ? null : pageOf(mounted);
    const stays =
      verdict.kind === "in-place" &&
      open !== null &&
      urlPath(open.url) === urlPath(url);
    return stays || confirmLeavePage();
  }

  /** A navigation that did not land: the entry is the address turn's again. */
  function putBack(): void {
    const { address, pageOf } = getState();
    const turn = address === null ? null : pageOf(address);
    if (turn === null) return;
    browser().history.replaceState(own, "", turn.url);
    stamp(turn.url, turn.id);
  }

  async function navigate(
    asked: StreamNavigation,
    standing: string | null = null,
  ): Promise<boolean> {
    const id = (latest += 1);
    const overtaken = () => armed === null || id !== latest;
    getState().setNavigating(true);
    try {
      // A page may go on in the moment it is taken over, and Next.js listens to the history only after that.
      await Promise.resolve();
      if (overtaken()) return false;

      const known = outlet.recognise(asked.url);
      const url = known === null ? HOME : asked.url;
      const facts = pageFactsOf(known ?? outlet.recognise(HOME));
      const verdict: StreamVerdict =
        standing === null
          ? landingVerdict(getState().verdictFor({ ...asked, url }), facts)
          : { kind: "walk", turnId: standing };
      const may = await mayLeave(url, verdict);
      if (overtaken()) return false;
      if (!may) {
        putBack();
        return false;
      }

      const { history } = browser();
      const { address, land } = getState();
      const back = asked.trigger === "popstate";
      const again = verdict.kind === "in-place" && url === shown();
      const adds = !back && !asked.replaceUrl && !again;
      // An entry from before a reload has what Next.js keeps of another window.
      if (back) history.replaceState(own, "", url);
      // Whoever wrote the entry since may have lost the stamp, and Back needs it.
      if (adds && address !== null && turnStampOf(history.state) === null)
        stamp(shown(), address);
      const { scope } = around;
      const turnId = land({ verdict, url, facts, scope, wroteLocation: true });
      stamp(url, turnId, adds ? "pushState" : "replaceState");
      return true;
    } finally {
      if (id === latest) getState().setNavigating(false);
    }
  }

  async function go(
    url: string,
    { replace = false, answer = false, from = null }: StreamGoing = {},
  ): Promise<boolean> {
    const taken =
      from === null
        ? "router"
        : takeInTurn(getState(), outlet, from, url, replace);
    if (taken !== "router") return taken === "taken";
    return navigate({
      url,
      trigger: "imperative",
      // The entry is the address turn's: no other page replaces it.
      replaceUrl: replace && (from === null || from === getState().mounted),
      answer,
      restoredTurn: null,
    });
  }

  /** A press on a link of the dashboard, wherever it stands. All others are the browser's. */
  function onClick(event: MouseEvent): void {
    const link = pressedLink(event);
    if (link === null) return;
    const from =
      link.closest<HTMLElement>("[data-stream-turn]")?.dataset.streamTurn ??
      null;
    const turn = from === null ? null : getState().pageOf(from);
    const { origin } = browser().location;
    // Written from its page's own address, and not from the one the browser shows.
    const to = new URL(
      link.getAttribute("href") ?? "",
      `${origin}${turn?.url ?? shown()}`,
    );
    if (to.origin !== origin || !isOfDashboard(to.pathname)) return;
    event.preventDefault();
    void go(`${to.pathname}${to.search}${to.hash}`, { from });
  }

  function onPopState(event: PopStateEvent): void {
    if (!isOfDashboard(browser().location.pathname)) return;
    // Next.js would ask the server for the page of an entry from before a reload, and draw everything anew.
    event.stopImmediatePropagation();
    void navigate({
      url: shown(),
      trigger: "popstate",
      replaceUrl: false,
      answer: false,
      restoredTurn: turnStampOf(event.state),
    });
  }

  /** The page the browser shows is the conversation's. */
  function begin(): void {
    const { history } = browser();
    const { pageOf, verdictFor, land, restoreColumn } = getState();
    // The word for the layout is about to go from the address.
    const url = askedLayout(shown()).address;
    const facts = pageFactsOf(outlet.recognise(url));
    const stamped = turnStampOf(history.state);
    const verdict: StreamVerdict =
      stamped !== null && pageOf(stamped) !== null
        ? { kind: "walk", turnId: stamped }
        : verdictFor({
            url,
            trigger: "imperative",
            replaceUrl: false,
            answer: false,
            restoredTurn: null,
          });
    const turnId = land({
      verdict: landingVerdict(verdict, facts),
      url,
      facts,
      scope: around.scope,
      wroteLocation: true,
    });
    restoreColumn();
    // Next.js does not listen yet: what it keeps here stays as it is.
    if (turnId !== null)
      history.replaceState(withTurnStamp(history.state, turnId), "");
    own = history.state;
  }

  return {
    follow(surroundings) {
      around = surroundings;
    },
    arm() {
      const token = {};
      armed = token;
      const from = browser();
      getState().arm(around.scope);
      begin();
      // React hears a press at the document too. Where a part keeps it from the row around it, it does not get to the window.
      from.document.addEventListener("click", onClick);
      // Before Next.js, which listens to the same.
      from.addEventListener("popstate", onPopState, { capture: true });
      return () => {
        from.document.removeEventListener("click", onClick);
        from.removeEventListener("popstate", onPopState, { capture: true });
        if (armed !== token) return;
        armed = null;
        getState().disarm();
      };
    },
    takeOver() {
      const { address } = getState();
      if (armed === null || address === null) return;
      const { history } = browser();
      if (turnStampOf(history.state) !== null) return;
      own = withTurnStamp(history.state, address);
      history.replaceState(own, "");
    },
    go,
    adoptUrl(turnId, url) {
      if (armed === null) return;
      if (getState().adoptUrl(turnId, url)) stamp(url, turnId);
    },
    async standOnView() {
      const { centre, pageOf } = getState();
      const turn = centre === null ? null : pageOf(centre);
      if (turn === null || turn.url === shown()) return;
      await navigate(
        {
          url: turn.url,
          trigger: "imperative",
          replaceUrl: false,
          answer: false,
          restoredTurn: null,
        },
        turn.id,
      );
    },
  };
}

/** `/dashboard` itself, or an address below it. */
function isOfDashboard(path: string): boolean {
  return path === HOME || path.startsWith(`${HOME}/`);
}

/**
 * The link that was pressed the plain way. `null` for a press the browser answers
 * by itself, as on every website: with a key held or another button, on a link that
 * opens elsewhere or is saved, on one to a place in the page it stands in, and on
 * one that somebody has answered already.
 */
function pressedLink(event: MouseEvent): HTMLAnchorElement | null {
  const { altKey, button, ctrlKey, defaultPrevented, metaKey, shiftKey } =
    event;
  if (defaultPrevented || button !== 0) return null;
  if (altKey || ctrlKey || metaKey || shiftKey) return null;
  const pressed = event.target;
  const link = pressed instanceof Element ? pressed.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement)) return null;
  const elsewhere = link.target !== "" && link.target !== "_self";
  if (elsewhere || link.hasAttribute("download")) return null;
  return link.getAttribute("href")?.startsWith("#") ? null : link;
}

const RouterContext = createContext<StreamRouter | null>(null);

/** Stands around the frame for as long as it is on the screen, and hands the router down to `useStreamRouter()`. */
export function StreamRouterProvider({ children }: { children?: ReactNode }) {
  const stream = useStreamStore();
  const outlet = useTurnOutlet();
  const scope = useOpenShop().shop?.id ?? "";
  const { layout } = useStreamLayout();
  const [router] = useState(() => createStreamRouter(stream, outlet));

  useLayoutEffect(
    () => router.follow({ scope, layout }),
    [router, scope, layout],
  );
  // Before the effects of the pages: one of them may go on at once.
  useLayoutEffect(() => router.arm(), [router]);
  // At each drawing: Next.js writes the entry right before.
  useLayoutEffect(() => router.takeOver());

  return createElement(RouterContext, { value: router }, children);
}

/** The way to another page for what stands around the column. A page in it has `go` of `useTurn()`. */
export function useStreamRouter(): StreamRouter {
  const router = useContext(RouterContext);
  if (router === null)
    throw new Error("useStreamRouter() needs a StreamRouterProvider.");
  return router;
}
