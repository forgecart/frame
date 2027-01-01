"use client";

import {
  Component,
  createContext,
  createElement,
  Suspense,
  use,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";

import type { PageComponent, PageFile } from "../page/page-file.ts";
import type { StreamPageTurn } from "../type/stream/stream.types.ts";
import type {
  DrawnTurnPage,
  TurnRecognition,
} from "../type/stream/turn-route.types.ts";
import { pageFactsOf } from "../util/stream/stream-route-facts.ts";
import { urlPath } from "../util/stream/stream-url.ts";
import { TurnPageDrawer } from "../util/stream/turn-page-drawer.ts";
import { recognise } from "../util/stream/turn-recognizer.ts";

/** How the code of a page came. */
type Fetched =
  { readonly component: PageComponent } | { readonly error: unknown };

interface Fetching {
  /** The first try. Whoever draws it waits for the same promise each time, so React sees that it is done. */
  readonly first: Promise<Fetched>;
  latest: Promise<Fetched>;
  failed: boolean;
}

/** The code of a page is the same for everybody, so it is fetched once for as long as the program runs. */
const fetching = new WeakMap<PageFile, Fetching>();

async function fetched(page: PageFile): Promise<Fetched> {
  try {
    return { component: await page.load() };
  } catch (error) {
    const known = fetching.get(page);
    if (known !== undefined) known.failed = true;
    return { error };
  }
}

function fetchingOf(page: PageFile): Fetching {
  const known = fetching.get(page);
  if (known !== undefined) return known;
  const first = fetched(page);
  const made = { first, latest: first, failed: false };
  fetching.set(page, made);
  return made;
}

/** The component of `page`, fetched once; one that did not come is fetched again. */
async function componentOf(page: PageFile): Promise<PageComponent> {
  const known = fetchingOf(page);
  if (known.failed) {
    known.failed = false;
    known.latest = fetched(page);
  }
  const got = await known.latest;
  if ("error" in got) throw got.error;
  return got.component;
}

/**
 * THE TURN OUTLET: the page of one address, found and fetched while the browser
 * stays on the address it shows. Several turns are drawn at a time, each from
 * an address of its own, and this is the one way a page gets there: for the turn
 * that is the address and for every other alike.
 *
 * A page that stands in another one (a pane of the settings) brings that one
 * with it: the outer page is drawn, and the pane as its child.
 */
export interface StreamTurnOutlet {
  /** The dashboard has these pages now: one may be added to a program that runs. */
  follow(pages: readonly PageFile[]): void;
  /** What `url` means, `null` when no page has it — nothing is fetched. */
  recognise(url: string): TurnRecognition | null;
  /** The page of `url`, its code fetched; `null` for a URL that names none. */
  render(url: string): Promise<DrawnTurnPage | null>;
  /** A drawn page under another query or fragment of its own path: its components stay. */
  rebind(page: DrawnTurnPage, url: string): DrawnTurnPage;
  /**
   * A drawn page moved to ANOTHER PANE of the page that hosts it: the outer
   * component stays, and the pane's is swapped. `null` when `url` does not keep
   * the outer page: it names another one, which the caller draws afresh.
   */
  reseat(page: DrawnTurnPage, url: string): Promise<DrawnTurnPage | null>;
}

export function createStreamTurnOutlet(
  first: readonly PageFile[],
): StreamTurnOutlet {
  let pages = first;
  const outlet: StreamTurnOutlet = {
    follow(next) {
      pages = next;
    },
    recognise: (url) => recognise(url, pages),
    async render(url) {
      const recognised = outlet.recognise(url);
      if (recognised === null) return null;
      const { page, host } = recognised;
      if (host === null)
        return { recognised, component: await componentOf(page), pane: null };
      const [component, pane] = await Promise.all([
        componentOf(host),
        componentOf(page),
      ]);
      return { recognised, component, pane };
    },
    rebind(page, url) {
      const recognised = outlet.recognise(url);
      return recognised === null ? page : { ...page, recognised };
    },
    async reseat(page, url) {
      const recognised = outlet.recognise(url);
      const { host } = pageFactsOf(recognised);
      if (host === null || host !== pageFactsOf(page.recognised).host)
        return null;
      return outlet.render(url);
    },
  };
  return outlet;
}

const OutletContext = createContext<StreamTurnOutlet | null>(null);

/** Hands the way to the pages of this dashboard down to every turn. */
export function StreamTurnOutletProvider({
  pages,
  children,
}: {
  pages: readonly PageFile[];
  children?: ReactNode;
}) {
  const [outlet] = useState(() => createStreamTurnOutlet(pages));
  useLayoutEffect(() => outlet.follow(pages), [outlet, pages]);
  return createElement(OutletContext, { value: outlet }, children);
}

export function useTurnOutlet(): StreamTurnOutlet {
  const outlet = useContext(OutletContext);
  if (outlet === null)
    throw new Error("useTurnOutlet() needs a StreamTurnOutletProvider.");
  return outlet;
}

/** What is drawn at first, by the server and by the browser that takes it over. */
export interface FirstPage {
  readonly url: string;
  /** `null` when its code did not come. */
  readonly page: DrawnTurnPage | null;
}

/**
 * The page of `url` at the first drawing. The server waits for its code and sends
 * the page whole. The browser waits for the same code and then takes over what
 * stands there, so the page is drawn once.
 */
export function useFirstPage(url: string): FirstPage {
  const recognised = useTurnOutlet().recognise(url);
  if (recognised === null) throw new Error(`No page has the address ${url}.`);
  const { page, host } = recognised;
  const inner = fetchingOf(page).first;
  const outer = host === null ? inner : fetchingOf(host).first;
  const component = use(outer);
  const pane = use(inner);
  if ("error" in component || "error" in pane) return { url, page: null };
  return {
    url,
    page: {
      recognised,
      component: component.component,
      pane: host === null ? null : pane.component,
    },
  };
}

interface TurnPageState {
  /** The page that stands; `null` while it is on its way, or is not wanted. */
  readonly page: DrawnTurnPage | null;
  /** Its code did not come, or has a mistake. */
  readonly failed: boolean;
}

interface TurnPageHold extends TurnPageState {
  /** The second try. */
  retry(): void;
  /** For `TurnPage`: the page could not be drawn. */
  onFail(): void;
}

const NOTHING: TurnPageState = { page: null, failed: false };

/**
 * The page of one turn, for the frame that draws it: fetched while the turn is
 * `live`, kept while only its query, its fragment or its pane moves, made anew
 * when its `draw` count does. `first` is what was there at the first drawing.
 */
export function useTurnPage(
  { url, draw }: Pick<StreamPageTurn, "url" | "draw">,
  live: boolean,
  first?: FirstPage,
): TurnPageHold {
  const outlet = useTurnOutlet();
  const [state, setState] = useState<TurnPageState>(
    first === undefined
      ? NOTHING
      : { page: first.page, failed: first.page === null },
  );
  const [drawer] = useState(() => {
    const made = new TurnPageDrawer(outlet, {
      clear: () => setState(NOTHING),
      drawn: (page) => setState({ page, failed: false }),
      moved: (page) => setState({ page, failed: false }),
      failed(error) {
        setState({ page: null, failed: true });
        console.error(error);
      },
    });
    if (first !== undefined) made.hold(first.url, draw, first.page);
    return made;
  });
  // Another page takes this one's place: the old one is gone at once, and not a moment later.
  const [drawnAt, setDrawnAt] = useState(draw);
  if (drawnAt !== draw) {
    setDrawnAt(draw);
    setState(NOTHING);
  }
  useEffect(() => {
    if (live) drawer.follow(url, draw);
    else drawer.clear();
  }, [drawer, live, url, draw]);
  return {
    ...state,
    retry: () => drawer.retry(),
    onFail: () => setState({ page: null, failed: true }),
  };
}

/** Keeps the mistake of one page from the pages around it: without this, React takes all of them off the screen. */
class PageBoundary extends Component<
  { onFail(): void; children?: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onFail();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Draws the page of one turn: the page itself, or the page around it with the pane
 * that is open. `onFail` is told when it cannot be drawn. The server has no
 * `PageBoundary`: there the `Suspense` keeps the mistake, and the browser draws the
 * page again and finds it too.
 */
export function TurnPage({
  page: { component, pane, recognised },
  onFail,
}: {
  page: DrawnTurnPage;
  onFail(): void;
}) {
  return createElement(
    Suspense,
    null,
    createElement(
      PageBoundary,
      { onFail },
      createElement(
        component,
        null,
        // A pane with another part in its address is another pane.
        pane && createElement(pane, { key: urlPath(recognised.url) }),
      ),
    ),
  );
}
