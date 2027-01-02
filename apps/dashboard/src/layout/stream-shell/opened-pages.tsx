"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { useRights } from "@frame/data/person/person-provider.ts";
import type { ShellLayout } from "@frame/ui/type/stream/shell-layout.types.ts";

import { OpenPage } from "../../molecule/open-page/open-page.tsx";
import { StreamFeed } from "../../molecule/stream/stream-feed/stream-feed.tsx";
import type { PageFile } from "../../page/page-file.ts";
import { menuOf } from "../../service/sidebar.service.ts";
import { streamLabels } from "../../service/stream-labels.service.ts";
import { useStreamLayout } from "../../service/stream-layout.service.ts";
import { useFirstPage } from "../../service/stream-turn-outlet.service.ts";
import { useStream } from "../../service/stream.service.ts";
import type { StreamPageTurn } from "../../type/stream/stream.types.ts";

/** The content column, the one scroller. */
const CONTENT_COLUMN = "#layout-content";

/**
 * The pages that were opened, and before the list of them has begun the one of `url` alone:
 * all of them as one conversation, or in the classic layout the open one alone.
 */
export function OpenedPages({
  url,
  pages,
}: {
  /** The address of the first drawing. */
  url: string;
  /** The pages of this dashboard: a turn is named after them. */
  pages: readonly PageFile[];
}) {
  const first = useFirstPage(url);
  const entries = useStream((stream) => stream.entries);
  const mounted = useStream((stream) => stream.mounted);
  const restoreColumn = useStream((stream) => stream.restoreColumn);
  const { layout } = useStreamLayout();
  const { rights } = useRights();
  const { nameOf } = streamLabels(pages, menuOf(pages, rights));

  // The server and the first drawing know no list yet, so the page stands there without an id.
  // The turn that gets it later is drawn in the same place, or the page would be drawn a second time.
  const [firstId, setFirstId] = useState(mounted);
  if (firstId === null && mounted !== null) setFirstId(mounted);

  // Another layout draws the column anew: from its top it goes to the page in view. The
  // layout that the browser keeps comes together with the list, and is no other one.
  const drawnInRef = useRef<ShellLayout>(null);
  useLayoutEffect(() => {
    if (mounted === null) return;
    const before = drawnInRef.current ?? layout;
    drawnInRef.current = layout;
    if (before === layout) return;
    const column = document.querySelector(CONTENT_COLUMN);
    column?.scrollTo({ top: 0, behavior: "instant" });
    restoreColumn();
  }, [layout, mounted, restoreColumn]);

  const turns = entries.flatMap(({ turn }) =>
    turn.kind === "page" ? [turn] : [],
  );
  const Pages = layout === "classic" ? OpenPage : StreamFeed;
  return (
    <Pages
      turns={turns.length === 0 ? [turnBefore(url)] : turns}
      firstId={firstId ?? ""}
      first={first}
      nameOf={nameOf}
    />
  );
}

/** Stands in while there is no list: a turn without an id, of which nothing was read yet. */
function turnBefore(url: string): StreamPageTurn {
  return {
    kind: "page",
    id: "",
    url,
    draw: 0,
    title: null,
    trail: null,
    height: null,
    family: null,
    host: null,
  };
}
