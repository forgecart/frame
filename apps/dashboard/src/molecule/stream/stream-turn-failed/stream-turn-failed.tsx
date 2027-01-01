"use client";

import { ErrorState } from "@frame/ui/atom/error-state/error-state.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import { words } from "./words.ts";

/**
 * A PAGE THAT COULD NOT BE DRAWN — what stands in a turn (or in the full
 * frame) when its page's code did not load or its URL names a route a turn
 * cannot draw. The one house error state, with its one retry.
 */
export function StreamTurnFailed({ onRetry }: { onRetry: () => void }) {
  const said = useWords(words);
  return (
    <div className="block">
      <div data-testid="stream-turn-failed">
        <ErrorState
          title={said.title}
          description={said.description}
          onRetry={onRetry}
        />
      </div>
    </div>
  );
}
