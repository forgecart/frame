import { createElement, Fragment, useEffect } from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { StreamProvider, useStream } from "../../../service/stream.service.ts";
import type {
  StreamLanding,
  StreamPageTurn,
} from "../../../type/stream/stream.types.ts";
import { pageTurns } from "../../../util/stream/stream-turns.ts";
import { StreamTurnShimmer } from "./stream-turn-shimmer.tsx";

const nameOf = (turn: StreamPageTurn) => turn.title ?? "";

/** A made-up page that was so high when it was last drawn. */
const pageOf = (height: number | null): StreamPageTurn => ({
  kind: "page",
  id: "sample.1",
  url: "/dashboard/goods/blue-cup",
  draw: 0,
  title: "Blue cup",
  trail: "Goods",
  height,
  family: "goods",
  host: null,
});

/** The outline in a box as high as the page was, as the frame of a page sets it. */
function Outline({
  turn,
  live,
}: {
  turn: StreamPageTurn;
  /** The page is drawn now. */
  live?: boolean;
}) {
  return createElement(
    "div",
    {
      className: "flex flex-col overflow-hidden",
      style: { height: turn.height ?? undefined },
    },
    createElement(StreamTurnShimmer, {
      turn,
      label: nameOf(turn),
      live,
      nameOf,
    }),
  );
}

/** A page of the goods is opened at `url`. */
const landingOn = (url: string): StreamLanding => ({
  verdict: { kind: "append" },
  url,
  facts: { hasPage: true, frame: "turn", family: "goods", host: null },
  scope: "sample",
  wroteLocation: true,
});

/** Two open pages that share their data. The first was typed into, so the second waits for it. */
function Waiting() {
  const arm = useStream((stream) => stream.arm);
  const disarm = useStream((stream) => stream.disarm);
  const forget = useStream((stream) => stream.forget);
  const land = useStream((stream) => stream.land);
  const recordReading = useStream((stream) => stream.recordReading);
  const touch = useStream((stream) => stream.touch);
  useEffect(() => {
    arm("sample");
    const cup = land(landingOn("/dashboard/goods/blue-cup"));
    const plate = land(landingOn("/dashboard/goods/red-plate"));
    if (cup !== null && plate !== null) {
      const read = { trail: "Goods", height: 500 };
      recordReading(cup, { ...read, title: "Blue cup" });
      recordReading(plate, { ...read, title: "Red plate" });
      touch(cup, true);
    }
    return () => {
      disarm();
      forget();
    };
  }, [arm, disarm, forget, land, recordReading, touch]);

  const pages = pageTurns(useStream((stream) => stream.state.turns));
  const liveness = useStream((stream) => stream.liveness);
  const arrival = useStream((stream) => stream.arrival);
  const isLive = ({ id }: StreamPageTurn) => liveness.get(id) === "live";
  const drawn = pages.filter(isLive).map(nameOf);
  const goneTo = pages.filter(({ id }) => id === arrival?.turnId).map(nameOf);
  const second = pages.at(1);
  return createElement(
    Fragment,
    null,
    second && createElement(Outline, { turn: second, live: isLive(second) }),
    createElement("p", null, `Drawn: ${drawn.join(", ")}`),
    createElement("p", null, `Gone to: ${goneTo.join(", ")}`),
  );
}

export const states: PartState[] = [
  { name: "far", draw: () => createElement(Outline, { turn: pageOf(500) }) },
  {
    name: "waits",
    draw: () =>
      createElement(StreamProvider, null, createElement(Waiting, null)),
  },
  {
    name: "heights",
    noPicture: true,
    draw: () =>
      [null, 130, 500, 3000].map((height) =>
        createElement(Outline, { key: height, turn: pageOf(height) }),
      ),
  },
];
