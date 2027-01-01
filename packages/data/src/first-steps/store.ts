import { createStore, type StoreApi } from "zustand/vanilla";

import { DataFault } from "../fault.ts";
import { FIRST_STEPS, type FirstStep, type FirstSteps } from "./first-steps.ts";

interface FirstStepsKnown {
  readonly done: Readonly<Record<FirstStep, boolean>>;
  /** Each of the three questions has ended once, with an answer or with a fault. */
  readonly answered: boolean;
  /** The person put the guide away. It stays away until another shop is open or the dashboard is loaded anew. */
  readonly dismissed: boolean;
}

interface FirstStepsState extends FirstStepsKnown {
  /** Asks for all three steps side by side, unless that is on its way or no longer needed. */
  ask(): void;
  /** Puts the guide away. */
  dismiss(): void;
  /** Says which shop is open. What is known of one shop never counts for another. */
  shopIs(id: string | null): void;
  /** Breaks off what is on its way. A later `ask()` works as before. */
  end(): void;
}

/** What is known of a shop that was not asked yet. */
const NOTHING_KNOWN: FirstStepsKnown = {
  done: { storefront: false, domain: false, publish: false },
  answered: false,
  dismissed: false,
};

/** Which first steps of the open shop are done, for one page and never for more. */
export function makeFirstSteps(source: FirstSteps): StoreApi<FirstStepsState> {
  let shop: string | null = null;
  /** The asking that is on its way, and how many of its questions have not ended. */
  let asking: { readonly own: AbortController; open: number } | undefined;

  /** The answer on one step; undefined where the question failed. */
  async function answerOn(
    step: FirstStep,
    signal: AbortSignal,
  ): Promise<boolean | undefined> {
    try {
      return await source.isDone(step, signal);
    } catch (fault) {
      // A call that failed leaves its step as it was, and the next asking puts it right.
      if (!(fault instanceof DataFault) && !signal.aborted)
        console.error(fault);
      return undefined;
    }
  }

  return createStore<FirstStepsState>()((set, get) => {
    async function question(
      step: FirstStep,
      from: NonNullable<typeof asking>,
    ): Promise<void> {
      const answer = await answerOn(step, from.own.signal);
      if (from.own.signal.aborted) return;
      from.open -= 1;
      if (from.open === 0) asking = undefined;
      set(({ done, answered }) => ({
        done: answer === undefined ? done : { ...done, [step]: answer },
        answered: answered || from.open === 0,
      }));
    }

    function end(): void {
      asking?.own.abort();
      asking = undefined;
    }

    return {
      ...NOTHING_KNOWN,

      ask() {
        const { done, dismissed } = get();
        if (asking !== undefined || dismissed) return;
        if (FIRST_STEPS.every((step) => done[step])) return;
        const next = {
          own: new AbortController(),
          open: FIRST_STEPS.length,
        };
        asking = next;
        for (const step of FIRST_STEPS) void question(step, next);
      },

      dismiss() {
        set({ dismissed: true });
      },

      shopIs(id) {
        const before = shop;
        shop = id;
        if (before === null || before === id) return;
        end();
        set(NOTHING_KNOWN);
      },

      end,
    };
  });
}
export type FirstStepsStore = ReturnType<typeof makeFirstSteps>;
