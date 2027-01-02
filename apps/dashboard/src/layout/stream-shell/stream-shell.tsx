"use client";

import type { ReactNode } from "react";

import {
  useRights,
  useSessionCheck,
} from "@frame/data/person/person-provider.ts";
import { ErrorState } from "@frame/ui/atom/error-state/error-state.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import { Rightbar } from "../../molecule/rightbar/rightbar.tsx";
import { Sidebar } from "../../molecule/sidebar/sidebar.tsx";
import type { PageFile } from "../../page/page-file.ts";
import { useBrowserTitle } from "../../service/browser-title.service.ts";
import { openPageOf, turnInView } from "../../service/open-page.service.ts";
import { RightbarProvider } from "../../service/rightbar.service.ts";
import { SidebarMenuProvider } from "../../service/sidebar-menu.service.ts";
import { SidebarPlateProvider } from "../../service/sidebar-plate.service.ts";
import { menuOf } from "../../service/sidebar.service.ts";
import { StreamChatProvider } from "../../service/stream-chat.service.ts";
import { streamLabels } from "../../service/stream-labels.service.ts";
import { useStream } from "../../service/stream.service.ts";
import { CommandBar } from "../command-bar/command-bar.tsx";
import { BarSeatProvider } from "./bar-seat.ts";
import { words } from "./words.ts";

/**
 * THE SHELL — the frame of the dashboard, in both layouts: the sidebar, the content column,
 * the drawer, and the COMMAND BAR for a header, a plate floating over the surface's foot:
 * the surface keeps the bar's height free, and the column takes it back to scroll under
 * the bar — its content still ends where the bar begins.
 *
 * `children` are the opened pages. They come and go in the column, and the frame stays.
 */
export function StreamShell({
  pages,
  address,
  children,
}: {
  /** The pages that a row of the menu can come from. */
  pages: readonly PageFile[];
  /** The address it was opened with: what is marked is read off it while no page is in view. */
  address: string;
  children?: ReactNode;
}) {
  const { rights } = useRights();
  const turn = useStream(turnInView);
  const { namesOf } = streamLabels(pages, menuOf(pages, rights));
  useBrowserTitle(namesOf(openPageOf(turn, address)));

  return (
    <SidebarPlateProvider>
      <StreamChatProvider>
        <RightbarProvider>
          <SidebarMenuProvider pages={pages} address={address}>
            <BarSeatProvider>
              <div className="size-full">
                {/* The app surface: a column — the menu beside the content, and the command
                bar laid over its foot. The surface keeps the bar's height free under the
                row (styles/pages/layout.css, == The shell ==). The sidebar takes it back
                and stands beside the bar, down to the window's foot; the content column
                takes it back and runs on under the bar. */}
                <div className="fc-app-surface relative z-10 flex flex-col">
                  <div className="relative flex min-h-0 flex-1">
                    <Sidebar />

                    <div className="flex h-full min-w-0 grow flex-col">
                      <SessionNotice />

                      {/* The content frame. Its column has the pages and is the one scroller. The
                      column's box reaches past this frame, down to the surface's floor, while
                      a command bar stands there; the frame itself ends where the bar begins. */}
                      <div className="fc-page-box relative flex min-h-0 flex-1 flex-col">
                        <div
                          id="layout-content"
                          className="min-h-0 flex-1 overflow-y-auto"
                        >
                          {children}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Over the surface's foot, taking no room in it: the room is the height the bar
                  publishes, which the surface keeps free and the column takes back — one value
                  for both, so the column's box never moves while the bar grows. */}
                  <CommandBar className="absolute inset-x-0 bottom-0 z-30" />

                  <Rightbar />
                </div>
              </div>
            </BarSeatProvider>
          </SidebarMenuProvider>
        </RightbarProvider>
      </StreamChatProvider>
    </SidebarPlateProvider>
  );
}

/**
 * The session check got no verdict — a missed budget, a lost connection, a network error.
 * The session and the page stand; Try again runs the same check that ran before the page
 * opened, and only a refusal ends the session.
 */
function SessionNotice() {
  const said = useWords(words);
  const { unconfirmed, checking, check } = useSessionCheck();
  if (!unconfirmed) return null;
  return (
    <div
      className="relative z-20 shrink-0 px-4 pt-3"
      data-testid="shell-offline"
    >
      <ErrorState
        tone="warning"
        title={said.unconfirmed}
        description={said.unconfirmedHint}
        busy={checking}
        onRetry={() => void check()}
      />
    </div>
  );
}
