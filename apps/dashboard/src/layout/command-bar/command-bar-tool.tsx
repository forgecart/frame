"use client";

import type { ReactNode } from "react";

import { useOnceCalm } from "./command-bar-calm.ts";
import styles from "./command-bar-tool.module.css";

/**
 * THE PLACE OF ONE TOOL IN THE BAR'S LINE, for a tool that is not there on every page. It comes
 * and goes in the bar's own movement (`command-bar-tool.module.css`), and the box has the room it
 * leaves. On the first page it stands, or is not there, without a movement.
 */
export function CommandBarTool({
  stands,
  side = "start",
  children,
}: {
  /** The open page has a use for it. */
  stands: boolean;
  /** The end of the bar it stands at: there it keeps still while its place opens and closes. */
  side?: "start" | "end";
  children?: ReactNode;
}) {
  /** It is seen: it comes and goes once the browser is done with the page. */
  const here = useOnceCalm(stands, null);
  return (
    <div
      className={styles.tool}
      data-here={here ? "" : undefined}
      data-side={side}
      inert={!stands}
    >
      <div>{children}</div>
    </div>
  );
}
