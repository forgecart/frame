"use client";

import { useEffectEvent, useLayoutEffect, useRef } from "react";

import type { FirstPage } from "../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../service/stream.service.ts";
import type { StreamPageTurn } from "../../type/stream/stream.types.ts";
import { columnMotion } from "../../util/stream/stream-landing.ts";
import { StreamTurnFrame } from "../stream/stream-turn-frame/stream-turn-frame.tsx";

/** The content column, the one scroller. */
const CONTENT_COLUMN = "#layout-content";

/**
 * THE OPEN PAGE ALONE — what the content column shows in the classic layout, where the stream
 * layout has its feed. It is the page the router stands on, in the frame every page has in the
 * conversation, and the one before it is gone. The conversation goes on being kept: Back and
 * Forward find their pages in it, and so does the stream layout.
 *
 * Another page begins at its top. The page that is open, asked for once more, goes back there.
 */
export function OpenPage({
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
  /** The open page. Empty before the first landing, as the id of the turn that stands in until then. */
  const openId = useStream((stream) => stream.mounted ?? stream.centre ?? "");
  const address = useStream((stream) => stream.address);
  const centreOn = useStream((stream) => stream.centreOn);
  const arrival = useStream((stream) => stream.arrival);
  /** The page that plays the arrival motion, if the latest arrival opened one. */
  const entering = arrival?.enter === true ? arrival.turnId : null;
  const hostRef = useRef<HTMLDivElement>(null);
  /** The page that stands in the column: at first the one the server drew, and its reader may have scrolled already. */
  const standingRef = useRef(firstId);

  // By the page and not by its arrival: an answer that follows it at once is a newer one.
  useLayoutEffect(() => {
    if (openId === "") return;
    if (standingRef.current !== openId) toTop(hostRef.current, "instant");
    standingRef.current = openId;
    centreOn(openId);
  }, [openId, centreOn]);

  const arrive = useEffectEvent(() => {
    if (arrival?.kind !== "scroll" || arrival.turnId !== openId) return;
    toTop(hostRef.current, columnMotion());
  });

  useLayoutEffect(() => {
    arrive();
  }, [arrival]);

  const turn = turns.find(({ id }) => id === openId);
  const isFirst = openId === firstId;
  return (
    <div ref={hostRef} className="relative block">
      {/* By the turn's id: another page gets a frame of its own. */}
      {turn && (
        <StreamTurnFrame
          key={isFirst ? "first" : turn.id}
          turn={turn}
          position={1}
          setSize={1}
          live
          address={turn.id === address}
          inView
          near
          entering={turn.id === entering}
          last
          first={isFirst && turn.draw === 0 ? first : undefined}
          nameOf={nameOf}
        />
      )}
    </div>
  );
}

/** The column around `host` goes to its top. */
function toTop(host: HTMLElement | null, behavior: ScrollBehavior): void {
  host?.closest(CONTENT_COLUMN)?.scrollTo({ top: 0, behavior });
}
