"use client";

import type { ReactNode } from "react";

import { useStreamRouter } from "../../../service/stream-router.service.ts";
import { useStream } from "../../../service/stream.service.ts";
import type { TurnRecognition } from "../../../type/stream/turn-route.types.ts";
import {
  TurnContext,
  type Turn,
  type TurnSeat,
} from "../../../util/stream/stream-turn-context.ts";

/**
 * ONE TURN'S SCOPE — what stands between a turn's frame and its page, and the
 * reason why every part of the page reads ITS turn in `useTurn()`. It draws
 * nothing itself.
 *
 * `page` is what the address of the DRAWN page says. It is behind the turn's own
 * while another pane is on its way, so no page reads a part of an address that is
 * not its own.
 */
export function StreamTurnScope({
  seat: { box, ...seat },
  page,
  children,
}: {
  seat: TurnSeat;
  page: TurnRecognition;
  children?: ReactNode;
}) {
  const router = useStreamRouter();
  const touch = useStream((stream) => stream.touch);
  const { url, params, query, fragment } = page;
  const turn: Turn = {
    ...seat,
    url,
    params,
    query,
    fragment,
    element() {
      if (box.current === null) throw new Error("The page is not drawn.");
      return box.current;
    },
    go(to, how) {
      // Only the path of this base counts: it is never asked for.
      const { pathname, search, hash } = new URL(to, `http://turn${url}`);
      return router.go(`${pathname}${search}${hash}`, {
        ...how,
        from: seat.id === "" ? null : seat.id,
      });
    },
    adoptUrl: (to) => router.adoptUrl(seat.id, to),
    touched: () => touch(seat.id, true),
    settled: () => touch(seat.id, false),
  };
  return <TurnContext value={turn}>{children}</TurnContext>;
}
