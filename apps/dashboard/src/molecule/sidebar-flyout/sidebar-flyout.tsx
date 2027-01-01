"use client";

import { useRef, type CSSProperties } from "react";

import type { MenuItem, OpenEntry } from "../../type/sidebar.types.ts";
import { useMenuPopout } from "../../util/menu-popout.ts";

/** The address of a link: the route, and its query where it has one. */
function addressOf({ route, query }: MenuItem): string | undefined {
  return query === undefined
    ? route
    : `${route}?${new URLSearchParams(query).toString()}`;
}

/**
 * A GROUP OF THE SMALL SIDEBAR: its tile, and its pages in a pop-out beside the
 * plate. The tile of a group with a page of its own is the link to that page.
 * How the pop-out opens, closes and is walked is `useMenuPopout`'s
 * (util/menu-popout.ts); which group is open is the store's
 * (service/sidebar-flyout.service.ts), and the small sidebar provides one for
 * all its groups and the profile menu.
 */
export function SidebarFlyout({
  group,
  openEntry,
  className = "",
  style,
}: {
  group: MenuItem;
  /** Where the open page stands in the menu: what is marked is read off it. */
  openEntry: OpenEntry | null;
  className?: string;
  style?: CSSProperties;
}) {
  const host = useRef<HTMLDivElement>(null);
  const tile = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  const popout = useRef<HTMLDivElement>(null);
  /** The group has a page of its own. */
  const leads = group.route !== undefined;

  const menu = useMenuPopout({
    host: () => host.current,
    button: () => tile.current!,
    popout: () => popout.current ?? undefined,
    name: () => group.label,
    beside: () => true,
    leads: () => leads,
  });

  const { badge } = group;
  const active = openEntry?.item === group;
  /** What the tile says of the open page: it is the group's own, or one of its rows has it. */
  const own = leads && openEntry?.row === null ? "page" : "true";

  const shared = {
    ref: tile,
    className: `menu-tile ${active ? "active" : ""}`.trim(),
    "aria-haspopup": "menu",
    "aria-current": active ? own : undefined,
    "aria-expanded": menu.opened,
    "aria-controls": menu.opened ? "fc-sidebar-flyout" : undefined,
    onClick: menu.onPress,
    onPointerEnter: menu.onPointerEnter,
    onPointerLeave: menu.onPointerLeave,
  } as const;
  const face = (
    <>
      <span className="menu-tile-icon">
        <span className={`iconify ${group.icon ?? ""}`} aria-hidden="true" />
        {badge && (
          <span className={`menu-tile-dot ${badge.class}`} aria-hidden="true" />
        )}
      </span>
      <span className="menu-tile-label">{group.label}</span>
      {badge && <span className="sr-only">{badge.text}</span>}
    </>
  );

  return (
    <div
      ref={host}
      className={`contents ${className}`}
      style={style}
      onKeyDown={menu.onKey}
      onBlur={menu.onFocusOut}
    >
      {leads ? (
        <a {...shared} href={addressOf(group)}>
          {face}
        </a>
      ) : (
        <button {...shared} type="button">
          {face}
        </button>
      )}

      {menu.opened && (
        <div
          ref={popout}
          id="fc-sidebar-flyout"
          popover="manual"
          role="menu"
          className="fc-sidebar-flyout dropdown dropdown-right rounded-box border-base-300 bg-base-100 text-base-content w-max max-w-80 min-w-52 border shadow-lg"
          data-testid="sidebar-flyout"
          aria-label={group.label}
          onPointerEnter={menu.onPointerStay}
          onPointerLeave={menu.onPointerLeave}
        >
          {/* The inset is the scroller's own, so a row's focus ring has room in it. */}
          <div className="max-h-[calc(100dvh-2rem-2px)] space-y-0.5 overflow-y-auto overscroll-contain p-1.5">
            <p
              className="text-base-content/70 flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium"
              aria-hidden="true"
            >
              {group.label}
              {badge && (
                <span
                  className={`badge badge-xs ${badge.class} ms-auto text-[10px]`}
                >
                  {badge.text}
                </span>
              )}
            </p>
            {(group.children ?? []).map((page) => {
              const isOpenPage = page === openEntry?.row;
              return (
                <a
                  key={addressOf(page)}
                  className={`menu-item ${isOpenPage ? "active" : ""}`.trim()}
                  role="menuitem"
                  href={addressOf(page)}
                  aria-current={isOpenPage ? "page" : undefined}
                  onClick={menu.leave}
                >
                  <span className="min-w-0 grow truncate" title={page.label}>
                    {page.label}
                  </span>
                  {page.badge && (
                    <span
                      className={`badge badge-xs ${page.badge.class} ms-auto text-[10px]`}
                    >
                      {page.badge.text}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
