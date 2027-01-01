"use client";

import { useRef, type CSSProperties } from "react";

import { useAuth, usePerson } from "@frame/data/person/person-provider.ts";
import { Avatar } from "@frame/ui/atom/avatar/avatar.tsx";
import {
  SHELL_LAYOUT_OPTIONS,
  type ShellLayout,
} from "@frame/ui/type/stream/shell-layout.types.ts";
import { useWords } from "@frame/ui/words/words.ts";

import type { PageFile } from "../../page/page-file.ts";
import { pages as allPages } from "../../page/pages.ts";
import { useRightbar } from "../../service/rightbar.service.ts";
import { useStreamLayout } from "../../service/stream-layout.service.ts";
import type {
  ProfileMenuLook,
  ProfileMenuShape,
} from "../../type/sidebar.types.ts";
import { useMenuPopout } from "../../util/menu-popout.ts";
import { isRouteActive } from "../../util/sidebar-nav.util.ts";
import { recognise } from "../../util/stream/turn-recognizer.ts";
import { words } from "./words.ts";

const SETTINGS = "/dashboard/settings";
const PROFILE = "/dashboard/settings/profile";

const SHAPES: Readonly<Record<ProfileMenuLook, ProfileMenuShape>> = {
  tile: {
    button: "menu-tile",
    place: "fc-sidebar-flyout dropdown-right w-62",
    face: 22,
  },
  phone: {
    button: "fc-profile-opener menu-tile",
    place: "fc-profile-above dropdown-top w-62",
    face: 26,
  },
  picture: {
    button: "fc-profile-opener btn btn-ghost btn-sm btn-circle",
    place: "dropdown-end mt-2 w-62",
    face: 28,
  },
};

/**
 * THE PROFILE MENU: settings and help, how the dashboard looks, the person's
 * own profile and the way out. One menu, the same behind each of its buttons:
 * a tile at the foot of the small sidebar, the last tile of the phone's menu,
 * and the picture in the top bar.
 *
 * It opens, closes and is walked like every menu of the sidebar
 * (`useMenuPopout`, util/menu-popout.ts); whoever draws the button provides the
 * store of the open menu it shares with its neighbours
 * (service/sidebar-flyout.service.ts).
 *
 * LAYOUT is switched in the menu itself. Before a switch and before signing out
 * the shell may ask, so the menu is closed first: a refusal then finds the focus
 * on the button.
 *
 * A ROW WHOSE PAGE IS NOT THERE is not drawn.
 */
export function ProfileMenu({
  look,
  url,
  pages = allPages,
  className = "",
  style,
}: {
  look: ProfileMenuLook;
  /** The open page's address: what is marked is read off it. */
  url: string;
  /** The pages that a row can lead to. */
  pages?: readonly PageFile[];
  className?: string;
  style?: CSSProperties;
}) {
  const said = useWords(words);
  const { person } = usePerson();
  const { logout } = useAuth();
  const rightbar = useRightbar();
  const { layout, switchTo, mayLeave } = useStreamLayout();

  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popout = useRef<HTMLDivElement>(null);

  const menu = useMenuPopout({
    host: () => host.current,
    button: () => button.current!,
    popout: () => popout.current ?? undefined,
    name: () => "profile-menu",
    beside: () => look === "tile",
    leads: () => false,
  });

  const shape = SHAPES[look];
  /** Two of the menu's buttons can stand in one window, so each menu has an id of its own. */
  const menuId = `fc-profile-menu-${look}`;

  const inSettings = isRouteActive(url, SETTINGS);
  const inProfile = isRouteActive(url, PROFILE);
  const onSettingsRow = inSettings && !inProfile;
  /** In the sidebar the button has the open entry's look on every settings page. The top bar marks nothing. */
  const marked = look !== "picture" && inSettings;

  /** The layout in use is no switch: the menu stays open. */
  function chooseLayout(next: ShellLayout): void {
    if (next === layout) return;
    menu.leave();
    void switchTo(next);
  }

  /** The Theme drawer gives the focus back to whoever holds it as it opens: the menu's button. */
  function openTheme(): void {
    menu.leave();
    rightbar.open();
  }

  async function signOut(): Promise<void> {
    menu.leave();
    if (await mayLeave("sign-out")) logout();
  }

  // The person's picture, or a figure until it is known whose it is. The button's words name it.
  const face = (
    <span
      className="grid shrink-0 place-items-center rounded-full"
      aria-hidden="true"
      style={{ width: shape.face, height: shape.face }}
    >
      {person === null ? (
        <span className="iconify lucide--user size-4" />
      ) : (
        <span className="grid">
          <Avatar
            email={person.emailAddress}
            // The e-mail address where no name is given.
            name={
              `${person.firstName} ${person.lastName}`.trim() ||
              person.emailAddress
            }
            size={shape.face}
            quiet
          />
        </span>
      )}
    </span>
  );

  return (
    <div
      ref={host}
      className={`contents fc-profile-menu-host ${className}`.trim()}
      style={style}
      onKeyDown={menu.onKey}
      onBlur={menu.onFocusOut}
    >
      <button
        ref={button}
        type="button"
        className={`${shape.button} ${marked ? "active" : ""}`.trim()}
        data-testid="profile-menu-trigger"
        aria-haspopup="menu"
        aria-current={marked ? "true" : undefined}
        aria-label={look === "picture" ? said.settingsAndHelp : undefined}
        title={look === "picture" ? said.settingsAndHelp : undefined}
        aria-expanded={menu.opened}
        aria-controls={menu.opened ? menuId : undefined}
        onClick={menu.onPress}
        onPointerEnter={menu.onPointerEnter}
        onPointerLeave={menu.onPointerLeave}
      >
        {look === "picture" ? (
          face
        ) : (
          <>
            <span className="menu-tile-icon">{face}</span>
            <span className="menu-tile-label">{said.settings}</span>
          </>
        )}
      </button>

      {menu.opened && (
        // It takes the focus itself when a press lands between its rows, so the menu it popped out
        // of, which stays while the focus is in there, stays for that too.
        <div
          ref={popout}
          popover="manual"
          role="menu"
          tabIndex={-1}
          className={`fc-profile-menu sidebar-menu dropdown ${shape.place} rounded-box border-base-300 bg-base-100 text-base-content border shadow-lg`}
          data-testid="profile-menu"
          id={menuId}
          aria-label={
            person === null
              ? said.settingsAndHelp
              : said.signedInAs(person.emailAddress)
          }
          onPointerEnter={menu.onPointerStay}
          onPointerLeave={menu.onPointerLeave}
        >
          {/* The inset is the scroller's own, so a row's focus ring has room in it. */}
          <div className="max-h-[calc(100dvh-2rem-2px)] space-y-0.5 overflow-y-auto overscroll-contain p-1.5">
            {person !== null && (
              <p
                className="text-base-content/70 truncate px-2.5 py-1.5 text-xs font-medium"
                aria-hidden="true"
                title={person.emailAddress}
              >
                {person.emailAddress}
              </p>
            )}

            {recognise(SETTINGS, pages) !== null && (
              <a
                className={`menu-item ${onSettingsRow ? "active" : ""}`.trim()}
                role="menuitem"
                href={SETTINGS}
                data-testid="profile-menu-settings"
                aria-current={onSettingsRow ? "page" : undefined}
                onClick={menu.leave}
              >
                <span
                  className="iconify lucide--settings size-4"
                  aria-hidden="true"
                />
                <span className="grow">{said.settings}</span>
              </a>
            )}
            <a
              className="menu-item"
              role="menuitem"
              href="https://docs.forgecart.com"
              target="_blank"
              data-testid="profile-menu-help"
              onClick={menu.leave}
            >
              <span
                className="iconify lucide--circle-question-mark size-4"
                aria-hidden="true"
              />
              <span className="grow">
                {said.help}
                <span className="sr-only"> {said.opensNewTab}</span>
              </span>
              <span
                className="iconify lucide--arrow-up-right text-base-content/50 size-3.5"
                aria-hidden="true"
              />
            </a>

            <hr className="border-base-300 mx-2.5 my-1.5" />

            <div className="menu-item" role="group" aria-label={said.layout}>
              <span
                className="iconify lucide--panels-top-left size-4"
                aria-hidden="true"
              />
              <span className="grow" aria-hidden="true">
                {said.layout}
              </span>
              <div className="tabs tabs-box tabs-xs flex-nowrap">
                {SHELL_LAYOUT_OPTIONS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={`tab ${layout === id ? "tab-active" : ""}`.trim()}
                    role="menuitemradio"
                    aria-checked={layout === id}
                    data-testid={`profile-menu-layout-${id}`}
                    onClick={() => chooseLayout(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="menu-item menu-item-link w-full text-start"
              role="menuitem"
              data-testid="profile-menu-theme"
              onClick={openTheme}
            >
              <span
                className="iconify lucide--palette size-4"
                aria-hidden="true"
              />
              <span className="grow">{said.theme}</span>
              <span
                className="iconify lucide--chevron-right text-base-content/50 size-3.5"
                aria-hidden="true"
              />
            </button>

            <hr className="border-base-300 mx-2.5 my-1.5" />

            {recognise(PROFILE, pages) !== null && (
              <a
                className={`menu-item ${inProfile ? "active" : ""}`.trim()}
                role="menuitem"
                href={PROFILE}
                data-testid="profile-menu-profile"
                aria-current={inProfile ? "page" : undefined}
                onClick={menu.leave}
              >
                <span
                  className="iconify lucide--user size-4"
                  aria-hidden="true"
                />
                <span className="grow">{said.myProfile}</span>
              </a>
            )}
            <button
              type="button"
              className="menu-item menu-item-link w-full text-start"
              role="menuitem"
              data-testid="profile-menu-sign-out"
              onClick={() => void signOut()}
            >
              <span
                className="iconify lucide--log-out size-4"
                aria-hidden="true"
              />
              <span className="grow">{said.signOut}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
