"use client";

import { Fragment, type CSSProperties } from "react";

import { LogoMark } from "@frame/ui/atom/logo-mark/logo-mark.tsx";

import { useSidebarEntries } from "../../directive/sidebar-entries.directive.ts";
import {
  SidebarFlyoutProvider,
  useSidebarFlyout,
} from "../../service/sidebar-flyout.service.ts";
import type {
  MenuItem,
  MenuSection,
  OpenEntry,
  RailEntry,
} from "../../type/sidebar.types.ts";
import { addressOf } from "../../util/sidebar-nav.util.ts";
import { ProfileMenu } from "../profile-menu/profile-menu.tsx";
import { SidebarFlyout } from "../sidebar-flyout/sidebar-flyout.tsx";

interface SidebarRailProps {
  sections: readonly MenuSection[];
  /** Where the open page stands in the menu: what is marked is read off it. */
  openEntry: OpenEntry | null;
  /** The open page's address: the profile menu marks its own row by it. */
  url: string;
  /** The name on the store's tile. */
  store: string;
  className?: string;
}

/** The place of a part of the menu, counted from the store's tile. */
function at(place: number | string): CSSProperties {
  return { "--fc-at": place } as CSSProperties;
}

/** The entries of all sections, one below the other. The store's tile stands before them. */
function entriesOf(sections: readonly MenuSection[]): RailEntry[] {
  return sections
    .flatMap(({ label, items }) =>
      items.map((item, index) => ({
        item,
        isRuledOff: label !== "" && index === 0,
      })),
    )
    .map((entry, index) => ({ ...entry, place: index + 1 }));
}

/**
 * THE SMALL SIDEBAR'S CONTENT, the menu beside the pages — each entry a tile:
 * its icon over its label. An entry with rows shows them in a pop-out beside
 * the plate (`SidebarFlyout`).
 *
 * Pure of data: the sidebar hands it the sections, what is open and the store.
 * The tiles' measures follow the window's height (styles/pages/layout.css), so
 * on a laptop every entry stands without scrolling; a lower window scrolls the
 * entries and keeps the rest.
 */
export function SidebarRail(props: SidebarRailProps) {
  return (
    <SidebarFlyoutProvider>
      <Rail {...props} />
    </SidebarFlyoutProvider>
  );
}

function Rail({
  sections,
  openEntry,
  url,
  store,
  className = "",
}: SidebarRailProps) {
  const flyouts = useSidebarFlyout();
  const { box, onWheel, onTouchMove, onKeyDown } = useSidebarEntries(openEntry);

  return (
    <div
      className={`fc-sidebar-rail ${className}`.trim()}
      data-testid="sidebar-small"
      onPointerMove={({ nativeEvent }) => flyouts.getState().moved(nativeEvent)}
    >
      <div className="fc-sidebar-rail-head">
        <a className="fc-logo-tile" href="/dashboard">
          <LogoMark className="logo-animated text-primary size-7" />
        </a>
      </div>

      <div
        className="fc-sidebar-step menu-tile menu-opener"
        style={at(0)}
        data-testid="store-switcher"
        title={store}
      >
        <span className="menu-tile-icon" aria-hidden="true">
          <span className="iconify lucide--store" />
          <span className="iconify lucide--chevrons-up-down" />
        </span>
        <span className="menu-tile-label">{store}</span>
      </div>

      <div className="fc-sidebar-menus">
        <div className="fc-sidebar-rail-room">
          <div
            ref={box}
            className="fc-sidebar-rail-entries fc-sidebar-entries"
            onWheel={onWheel}
            onTouchMove={onTouchMove}
            onKeyDown={onKeyDown}
          >
            {entriesOf(sections).map(({ item, place, isRuledOff }) => (
              <Fragment key={item.label}>
                {isRuledOff && (
                  <hr
                    className="fc-sidebar-step fc-sidebar-rule border-base-300 mx-2"
                    style={at(place)}
                  />
                )}
                {item.children ? (
                  <SidebarFlyout
                    className="fc-sidebar-step"
                    style={at(place)}
                    group={item}
                    openEntry={openEntry}
                  />
                ) : (
                  <Tile
                    item={item}
                    place={place}
                    active={item === openEntry?.row}
                  />
                )}
              </Fragment>
            ))}
          </div>
        </div>
      </div>

      <hr
        className="fc-sidebar-step border-base-300 mx-(--glass-rim) my-1 border-dashed"
        style={at("var(--fc-steps)")}
      />
      <ProfileMenu
        className="fc-sidebar-step"
        style={at("var(--fc-steps)")}
        look="tile"
        url={url}
      />
    </div>
  );
}

/** An entry without rows: the link to its page. */
function Tile({
  item,
  place,
  active,
}: {
  item: MenuItem;
  place: number;
  active: boolean;
}) {
  const { badge } = item;
  return (
    <a
      className={`fc-sidebar-step menu-tile ${active ? "active" : ""}`.trim()}
      style={at(place)}
      href={addressOf(item)}
      aria-current={active ? "page" : undefined}
    >
      <span className="menu-tile-icon">
        <span className={`iconify ${item.icon ?? ""}`} aria-hidden="true" />
        {badge && (
          <span className={`menu-tile-dot ${badge.class}`} aria-hidden="true" />
        )}
      </span>
      <span className="menu-tile-label">{item.label}</span>
      {badge && <span className="sr-only">{badge.text}</span>}
    </a>
  );
}
