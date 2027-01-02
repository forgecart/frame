"use client";

import {
  notFound,
  redirect,
  usePathname,
  useSearchParams,
} from "next/navigation";
import { createElement, useState } from "react";

import { LayoutAlpha } from "../../layout/layout-alpha/layout-alpha.tsx";
import { OpenedPages } from "../../layout/stream-shell/opened-pages.tsx";
import { StreamShell } from "../../layout/stream-shell/stream-shell.tsx";
import { pagesOf } from "../../page/pages.ts";
import { StreamRouterProvider } from "../../service/stream-router.service.ts";
import { StreamTurnOutletProvider } from "../../service/stream-turn-outlet.service.ts";
import { urlPath } from "../../util/stream/stream-url.ts";
import { recognise } from "../../util/stream/turn-recognizer.ts";

const HOME = "/dashboard";

/** The open pages, one below the other, with the frame of the dashboard around them. */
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
  const recognised = recognise(first, pages);
  if (recognised === null) {
    // A copy without a page at `/dashboard` itself would be led there for ever.
    if (urlPath(first) === HOME) notFound();
    redirect(HOME);
  }
  // The page opens another one, and the browser shows the address of that one.
  if (recognised.url !== first) redirect(recognised.url);
  return createElement(
    StreamTurnOutletProvider,
    { pages },
    createElement(
      StreamRouterProvider,
      null,
      createElement(
        LayoutAlpha,
        null,
        createElement(
          StreamShell,
          { pages, address: first },
          createElement(OpenedPages, { url: first, pages }),
        ),
      ),
    ),
  );
}
