"use client";

import {
  notFound,
  redirect,
  usePathname,
  useSearchParams,
} from "next/navigation";
import { createElement, createRef, useState } from "react";

import { StreamShell } from "../../layout/stream-shell/stream-shell.tsx";
import { StreamTurnFailed } from "../../molecule/stream/stream-turn-failed/stream-turn-failed.tsx";
import { StreamTurnScope } from "../../molecule/stream/stream-turn-scope/stream-turn-scope.tsx";
import { pagesOf } from "../../page/pages.ts";
import { StreamRouterProvider } from "../../service/stream-router.service.ts";
import {
  StreamTurnOutletProvider,
  TurnPage,
  useFirstPage,
  useTurnPage,
  type FirstPage,
} from "../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../service/stream.service.ts";
import type { StreamPageTurn } from "../../type/stream/stream.types.ts";
import { urlPath } from "../../util/stream/stream-url.ts";
import { recognise } from "../../util/stream/turn-recognizer.ts";

const HOME = "/dashboard";

/**
 * The open pages, one below the other, in plain boxes: it stands in for the frame
 * of a page and the column until those are here.
 */
export function Column({
  withSheetPages,
}: {
  /** The server was started with the sample pages. The browser cannot know it by itself. */
  withSheetPages: boolean;
}) {
  const pages = pagesOf(withSheetPages);
  const path = usePathname();
  const query = useSearchParams().toString();
  // Next.js may hand in another address later. The first page is the one of the first drawing.
  const [first] = useState(query === "" ? path : `${path}?${query}`);
  if (recognise(first, pages) === null) {
    // A copy without a page at `/dashboard` itself would be led there for ever.
    if (urlPath(first) === HOME) notFound();
    redirect(HOME);
  }
  return createElement(
    StreamTurnOutletProvider,
    { pages },
    createElement(
      StreamRouterProvider,
      null,
      createElement(
        StreamShell,
        { pages, address: first },
        createElement(OpenPages, { url: first }),
      ),
    ),
  );
}

type OpenPage = Pick<StreamPageTurn, "id" | "url" | "draw">;

function OpenPages({ url }: { url: string }) {
  const first = useFirstPage(url);
  const entries = useStream((stream) => stream.entries);
  const mounted = useStream((stream) => stream.mounted);

  // The server and the first drawing know no list yet, so the page stands there without an id.
  // The turn that gets it later is drawn in the same place, or the page would be drawn a second time.
  const [firstId, setFirstId] = useState(mounted);
  if (firstId === null && mounted !== null) setFirstId(mounted);

  const turns = entries.flatMap(({ turn }): OpenPage[] =>
    turn.kind === "page" ? [turn] : [],
  );
  const drawn = turns.length === 0 ? [{ id: "", url, draw: 0 }] : turns;
  return createElement(
    "div",
    null,
    drawn.map((turn) => {
      const isFirst = turn.id === (firstId ?? "");
      return createElement(PlainFrame, {
        key: isFirst ? "first" : turn.id,
        turn,
        first: isFirst ? first : undefined,
      });
    }),
  );
}

function PlainFrame({ turn, first }: { turn: OpenPage; first?: FirstPage }) {
  const { id } = turn;
  // The lint takes `createElement` for a function that reads a `useRef` while the page is drawn.
  const [box] = useState(() => createRef<HTMLElement>());
  const isLive = useStream(({ liveness }) => liveness.get(id) !== "unmounted");
  const isAddress = useStream((stream) => stream.address === id);
  const isInView = useStream((stream) => stream.centre === id);
  const { page, failed, retry, onFail } = useTurnPage(turn, isLive, first);

  const seat = {
    id,
    inView: isInView,
    near: isLive,
    isAddress,
    titlePinned: false,
    box,
  };
  const named = page?.recognised.host ?? page?.recognised.page;
  return createElement(
    "article",
    {
      ref: box,
      "aria-label": named?.title,
      "aria-busy": isLive && page === null && !failed ? "true" : undefined,
      "data-stream-turn": id,
      "data-stream-turn-address": isAddress ? "" : undefined,
    },
    failed && createElement(StreamTurnFailed, { onRetry: retry }),
    page &&
      createElement(
        StreamTurnScope,
        { seat, page: page.recognised },
        createElement(TurnPage, { page, onFail }),
      ),
  );
}
