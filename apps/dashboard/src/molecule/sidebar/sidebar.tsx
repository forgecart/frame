"use client";

import type { CSSProperties } from "react";

import { useSidebarMenu } from "../../service/sidebar-menu.service.ts";
import { useSidebarPlate } from "../../service/sidebar-plate.service.ts";
import { SidebarRail } from "../sidebar-rail/sidebar-rail.tsx";

/**
 * THE SIDEBAR — the plate beside the content and the small menu in it (`SidebarRail`), from
 * the window's top to its foot. Below `lg` there is no plate.
 *
 * THERE IS ONE MENU, with the same entries at the same places: it says where one is.
 *
 * The server knows no width and draws the plate for everybody. Until the browser has taken the
 * page over, the stylesheet alone hides it where it has no room.
 */
export function Sidebar() {
  const { sections, openEntry, url, store } = useSidebarMenu();
  const { beside } = useSidebarPlate();
  /**
   * The place of the menu's last part, counted from the store's: they come and go one after the
   * other. The entries stand between the store and the profile menu at the foot.
   */
  const steps = sections.flatMap(({ items }) => items).length + 1;

  return (
    <div className="fc-sidebar relative z-40 flex [@media(width<=64rem)]:hidden">
      {beside && (
        <div
          id="layout-sidebar"
          className="sidebar-menu"
          style={{ "--fc-steps": steps } as CSSProperties}
          data-testid="sidebar"
        >
          <SidebarRail
            className="fc-sidebar-content w-(--layout-sidebar-small-width)"
            sections={sections}
            openEntry={openEntry}
            url={url}
            store={store}
          />
        </div>
      )}
    </div>
  );
}
