import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import type {
  Domains,
  DomainUse,
  OwnDomain,
  OwnDomains,
  Site,
} from "./domains.ts";
import { ourSite, stepOf } from "./step.ts";

interface DomainsKnown {
  readonly phase: "loading" | "ready" | "error";
  /** Null while there is no list. */
  readonly domains: OwnDomains | null;
  /** Why there is no list, or why it is asked for no more; null in every other phase than `error`. */
  readonly fault: DataFault | null;
  /** Something in the list will change by itself. */
  readonly moving: boolean;
}

interface DomainsState extends DomainsKnown {
  /** Empties the list and reads it, and gives back what ends every reading. No answer that comes after that changes anything. */
  connect(): () => void;
  /** Empties the list and reads it anew. */
  reload(): void;
  /** Reads a list that is there once more, and leaves it in its place meanwhile. `byItself`: no person asked for it. */
  askAgain(byItself: boolean): void;
  /** Enters a domain. It stands in the list when the promise ends. */
  enter(name: string, use: DomainUse): Promise<void>;
  /** Asks the engine to look for the entry of a domain of the list now. */
  lookAgain(name: string): Promise<void>;
  /** Takes a domain back. It is out of the list when the promise ends. */
  takeBack(name: string): Promise<void>;
}

/** The engine has no such domain. */
const NOT_FOUND = "tenancy.domain_not_found";

const LOADING: DomainsKnown = {
  phase: "loading",
  domains: null,
  fault: null,
  moving: false,
};

function noAnswer(): DataFault {
  return new DataFault({ code: "unavailable", kind: "no-answer" });
}

/** A domain is not live yet, or waits for the first publish. One that another shop has counts too: that shop can let it go. */
function movesIn({ phase, domains }: DomainsKnown): boolean {
  if (phase !== "ready" || domains === null) return false;
  const { names, site } = domains;
  return names.some((domain) => {
    const { step, note } = stepOf(domain, site, names);
    return step !== "live" || note?.kind === "not-published";
  });
}

/** A domain that is there keeps its place, and a new one goes to the end. */
function putIn(names: readonly OwnDomain[], domain: OwnDomain): OwnDomain[] {
  return names.some(({ name }) => name === domain.name)
    ? names.map((each) => (each.name === domain.name ? domain : each))
    : [...names, domain];
}

/**
 * The own domains of the open shop, for the one page that shows them. `source` makes
 * a maker of the calls, a new one for each connection and each `reload`; it is null
 * where there is nobody to ask. When to ask again is for the page to say.
 */
export function createDomainsStore(
  source: (() => Domains) | null,
): StoreApi<DomainsState> {
  /** Undefined while nobody listens. */
  let connection: { maker: Domains | null } | undefined;
  /** The newest reading, also when it is over. */
  let reading: AbortController | undefined;
  /** The domains that were taken back, until the site is known to have left them. */
  let left: OwnDomain[] = [];

  /** The site is still said to stand at a domain that was taken back. */
  function stillAtLeft(site: Site | null): boolean {
    return (
      site !== null && site.address !== null && ourSite(site, left) === null
    );
  }

  /** The site of an answer. The engine moves it a moment after a domain was taken back, so until then it is not known. */
  function siteIn({ names, site }: OwnDomains): Site | null {
    // One that is in the list was entered again.
    left = left.filter(({ name }) => names.every((each) => each.name !== name));
    if (stillAtLeft(site)) return null;
    if (site !== null && site.address !== null) left = [];
    return site;
  }

  /** Whom to ask now. */
  function makerNow(): Domains {
    if (!connection?.maker) throw noAnswer();
    return connection.maker;
  }

  return createStore<DomainsState>()((set, get) => {
    function show(change: Partial<DomainsKnown>): void {
      set((state) => ({
        ...change,
        moving: movesIn({ ...state, ...change }),
      }));
    }

    /** Runs one reading, which ends the one before. */
    async function read(maker: Domains, byItself: boolean): Promise<void> {
      reading?.abort();
      const own = new AbortController();
      const { signal } = own;
      reading = own;
      try {
        const answer = await maker.read({ signal, byItself });
        if (signal.aborted) return;
        const domains = { ...answer, site: siteIn(answer) };
        show({ phase: "ready", domains, fault: null });
      } catch (thrown) {
        if (signal.aborted) return;
        const fault = thrown instanceof DataFault ? thrown : noAnswer();
        // Any other fault can be over a moment later, and the list may still hold.
        if (get().phase === "loading" || fault.kind === "refused")
          show({ phase: "error", fault });
      }
    }

    /** Empties the list and reads it with a new maker. */
    function begin(own: NonNullable<typeof connection>): void {
      own.maker = source === null ? null : source();
      if (own.maker === null) {
        show({ ...LOADING, phase: "error", fault: noAnswer() });
        return;
      }
      show(LOADING);
      void read(own.maker, false);
    }

    /** Runs one write, and `done` once it is answered. What was being read until then is older, so it is read once more. */
    async function write<Answer>(
      call: (maker: Domains) => Promise<Answer>,
      done: (answer: Answer) => void,
    ): Promise<void> {
      const maker = makerNow();
      const own = connection;
      const answer = await call(maker);
      if (own === undefined || own !== connection) return;
      reading?.abort();
      done(answer);
      // Once the session is over, nothing is read by itself any more.
      if (own.maker !== null && get().fault?.kind !== "refused")
        void read(own.maker, true);
    }

    const enter = (name: string, use: DomainUse) =>
      write(
        (maker) => maker.enter(name, use),
        (domain) => {
          const { domains } = get();
          if (domains === null) return;
          show({
            domains: { ...domains, names: putIn(domains.names, domain) },
          });
        },
      );

    /** The domain of the list with this name. */
    const domainOf = (name: string) =>
      get().domains?.names.find((each) => each.name === name);

    return {
      ...LOADING,

      connect() {
        reading?.abort();
        const own = { maker: null };
        connection = own;
        left = [];
        begin(own);
        return () => {
          if (connection !== own) return;
          connection = undefined;
          reading?.abort();
        };
      },

      reload() {
        if (connection !== undefined) begin(connection);
      },

      askAgain(byItself) {
        if (connection?.maker && get().phase === "ready")
          void read(connection.maker, byItself);
      },

      enter,

      async lookAgain(name) {
        makerNow();
        const domain = domainOf(name);
        // For the engine the same name once more means: look now.
        if (domain !== undefined) await enter(name, domain.use);
      },

      async takeBack(name) {
        // The list may be empty by the time of the answer.
        const domain = domainOf(name);
        await write(
          (maker) => takeBackOnce(maker, name),
          () => {
            if (domain !== undefined) left = [...left, domain];
            const { domains } = get();
            if (domains === null) return;
            show({
              domains: {
                ...domains,
                names: domains.names.filter((each) => each.name !== name),
                site: stillAtLeft(domains.site) ? null : domains.site,
              },
            });
          },
        );
      },
    };
  });
}
export type DomainsStore = ReturnType<typeof createDomainsStore>;

/** Takes a domain back. One that is gone already is what was asked for. */
async function takeBackOnce(maker: Domains, name: string): Promise<void> {
  try {
    await maker.takeBack(name);
  } catch (fault) {
    if (!(fault instanceof DataFault && fault.code === NOT_FOUND)) throw fault;
  }
}
