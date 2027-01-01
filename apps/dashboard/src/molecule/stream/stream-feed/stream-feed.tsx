"use client";

import { useWords } from "@frame/ui/words/words.ts";

import type { FirstPage } from "../../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../../service/stream.service.ts";
import type { StreamPageTurn } from "../../../type/stream/stream.types.ts";
import { StreamTurnFrame } from "../stream-turn-frame/stream-turn-frame.tsx";
import { words } from "./words.ts";

/**
 * THE STREAM'S FEED — the conversation, drawn: one frame per page turn, oldest
 * first, in the content column, which is the ONE scroller.
 */
export function StreamFeed({
  turns,
  firstId,
  first,
  nameOf,
}: {
  turns: readonly StreamPageTurn[];
  /** The turn of the page the server drew; empty while the list has not begun. */
  firstId: string;
  /** What the server drew. */
  first: FirstPage;
  /** What a page is called. */
  nameOf: (turn: StreamPageTurn) => string;
}) {
  const said = useWords(words);
  const navigating = useStream((stream) => stream.navigating);
  const liveness = useStream((stream) => stream.liveness);
  const address = useStream((stream) => stream.address);
  const centre = useStream((stream) => stream.centre);
  /** The turn playing the arrival motion, if the latest arrival appended one. */
  const entering = useStream(({ arrival }) =>
    arrival?.enter === true ? arrival.turnId : null,
  );
  return (
    <div className="relative block">
      <div
        className="flex flex-col"
        role="feed"
        aria-label={said.feed}
        aria-busy={navigating}
        data-testid="stream"
      >
        {turns.map((turn, index) => {
          const { id, draw } = turn;
          const isFirst = id === firstId;
          const live = liveness.get(id) !== "unmounted";
          return (
            <StreamTurnFrame
              key={isFirst ? "first" : id}
              turn={turn}
              position={index + 1}
              setSize={turns.length}
              live={live}
              address={id === address}
              inView={id === centre}
              near={live}
              entering={id === entering}
              last={index === turns.length - 1}
              first={isFirst && draw === 0 ? first : undefined}
              nameOf={nameOf}
            />
          );
        })}
      </div>
    </div>
  );
}
