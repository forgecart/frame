"use client";

import {
  Fragment,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";

import { LogoMark } from "@frame/ui/atom/logo-mark/logo-mark.tsx";
import { takeEscape } from "@frame/ui/util/take-escape.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { useSidebarEntries } from "../../directive/sidebar-entries.directive.ts";
import { ProfileMenu } from "../../molecule/profile-menu/profile-menu.tsx";
import {
  SidebarFlyoutProvider,
  useSidebarFlyout,
} from "../../service/sidebar-flyout.service.ts";
import { useSidebarMenu } from "../../service/sidebar-menu.service.ts";
import { useSidebarPlate } from "../../service/sidebar-plate.service.ts";
import type {
  MenuItem,
  MenuSection,
  NavEntry,
  NavPart,
  OpenEntry,
} from "../../type/sidebar.types.ts";
import { addressOf } from "../../util/sidebar-nav.util.ts";
import { urlPath } from "../../util/stream/stream-url.ts";
import styles from "./command-bar-nav.module.css";
import { CommandBarWebsite } from "./command-bar-website.tsx";
import { words } from "./words.ts";

/** What leads somewhere or does something, and closes the menu. A group's tile does not. */
const CHOICES = 'a[href]:not([aria-expanded]), [role="menuitem"]';
/** What the keyboard lands on when the menu was opened with a key. */
const FIRST_STOP = "a[href], button:not([disabled])";
/** A question or a list over everything has Escape first. */
const WINDOW = "dialog:modal";

interface CommandBarNavProps {
  isOpen: boolean;
  /** It was opened with a key: the keyboard comes in. */
  takesFocus: boolean;
  /** The menu's height with everything that is open in it, whenever it is another. */
  onMeasured: (height: number) => void;
  /** Something was chosen: the menu goes. */
  onChosen: () => void;
  /** The menu goes with Escape, and the page stays. And whether the keyboard was in here. */
  onLeft: (wasInside: boolean) => void;
}

/** The place of a part of the menu: they come one after the other. */
function at(place: number): CSSProperties {
  return { "--fc-at": place } as CSSProperties;
}

/** The menu's sections, each entry with its place. */
function partsOf(sections: readonly MenuSection[]): NavPart[] {
  let place = 0;
  return sections.map(({ label, items }) => ({
    label,
    entries: items.map((item) => ({ item, place: ++place })),
    next: ++place,
  }));
}

/** The label of the group the open page belongs to; `null` where it belongs to none. */
function groupOf(openEntry: OpenEntry | null): string | null {
  const item = openEntry?.item;
  return item?.children === undefined ? null : item.label;
}

function rowsId({ place }: NavEntry): string {
  return `fc-command-bar-nav-rows-${place}`;
}

function heightOf(element: Element | null | undefined): number {
  return element?.getBoundingClientRect().height ?? 0;
}

/**
 * THE MENU OF A PHONE, which rises out of the command bar where there is no room for the small
 * menu beside the pages. It is that same menu, made for a finger: the store at its top, then the
 * tiles, the icon over the word, in the same order and the same parts.
 *
 * It and the bar are one shape: the bar's own glass is drawn as high as the menu says it is
 * (`onMeasured`). It takes no room from the page.
 *
 * A GROUP'S ROWS open under the line its tile stands in, one group at a time. A press on the tile
 * opens the group's own page, where it has one, and its rows; once that page is open, or where
 * there is none, the next press closes them. As the menu opens, the group of the open page is open
 * already.
 *
 * THE WAY TO THE WEBSITE stands beside the store's name where the bar has no room for it
 * (`onPhone` of `service/sidebar-plate.service.ts`).
 *
 * THE HEIGHT IS KNOWN BEFORE THE MOVEMENT BEGINS. The rows, the menu and the glass all move at
 * once and on one curve, so what is measured is where they come to rest: everything that stands,
 * less what the moving rows take now, and the open group's rows in full. In a window too low for
 * it the tiles scroll.
 */
export function CommandBarNav(props: CommandBarNavProps) {
  // The menu's one pop-out, the profile menu.
  return (
    <SidebarFlyoutProvider>
      <Nav {...props} />
    </SidebarFlyoutProvider>
  );
}

function Nav({
  isOpen,
  takesFocus,
  onMeasured,
  onChosen,
  onLeft,
}: CommandBarNavProps) {
  const said = useWords(words);
  const { sections, openEntry, url, store } = useSidebarMenu();
  const { onPhone } = useSidebarPlate();
  const flyouts = useSidebarFlyout();
  const {
    box: scroller,
    follow,
    onWheel,
    onTouchMove,
    onKeyDown,
  } = useSidebarEntries(openEntry);

  const host = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  const parts = useMemo(() => partsOf(sections), [sections]);
  const [height, setHeight] = useState(0);

  /** The group whose rows stand open, by its label. While the menu goes it stays as it was. */
  const [openGroup, setOpenGroup] = useState(() =>
    isOpen ? groupOf(openEntry) : null,
  );
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setOpenGroup(groupOf(openEntry));
  }

  /** The rows of every group, also of those that are closed. */
  function rows(): HTMLElement[] {
    return Array.from(
      content.current?.querySelectorAll<HTMLElement>("[data-group]") ?? [],
    );
  }

  const measure = useEffectEvent(() => {
    const filled = heightOf(content.current);
    // A page that is hidden has no height to tell.
    if (filled === 0) return;
    const groups = rows();
    const opened = groups.find((group) => group.dataset.group === openGroup);
    const moving = groups.reduce((sum, group) => sum + heightOf(group), 0);
    const around = heightOf(body.current) - heightOf(scroller.current);
    const standing = filled - moving;
    const next = Math.round(
      around + standing + heightOf(opened?.firstElementChild),
    );
    if (next === height) return;
    setHeight(next);
    onMeasured(next);
  });

  /** The rows that open are brought into view, where the tiles scroll. */
  const followOpened = useEffectEvent(() => {
    const list = rows().find((group) => group.dataset.group === openGroup);
    if (list !== undefined) follow(list);
  });

  useLayoutEffect(() => {
    measure();
    followOpened();
  }, [openGroup, parts]);

  useLayoutEffect(() => {
    if (body.current === null || content.current === null) return;
    const watched = new ResizeObserver(() => measure());
    watched.observe(body.current, { box: "border-box" });
    watched.observe(content.current, { box: "border-box" });
    return () => watched.disconnect();
  }, []);

  useEffect(() => {
    if (!isOpen || !takesFocus) return;
    host.current
      ?.querySelector<HTMLElement>(FIRST_STOP)
      ?.focus({ preventScroll: true });
  }, [isOpen, takesFocus]);

  const isMine = useEffectEvent(
    () =>
      isOpen &&
      flyouts.getState().open === null &&
      document.querySelector(WINDOW) === null,
  );
  const leave = useEffectEvent(() =>
    onLeft(host.current?.contains(document.activeElement) === true),
  );
  useEffect(
    () =>
      takeEscape(
        document,
        () => isMine(),
        () => leave(),
      ),
    [],
  );

  /** With a key held the page opens elsewhere, and here all stays as it is. */
  function onGroupPress(event: MouseEvent, { label, route }: MenuItem): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    const isThere = route === undefined || urlPath(url) === route;
    setOpenGroup((open) => (open === label && isThere ? null : label));
  }

  function onPress({ target }: MouseEvent): void {
    if (target instanceof Element && target.closest(CHOICES) !== null)
      onChosen();
  }

  return (
    <div
      ref={host}
      id="fc-command-bar-nav"
      className={`sidebar-menu ${styles.nav}`}
      role="navigation"
      aria-label={said.menu}
      data-testid="phone-menu"
      data-open={isOpen ? "" : undefined}
      style={{ "--fc-nav-line": onPhone ? 8 : 7 } as CSSProperties}
      inert={!isOpen}
      onClick={onPress}
    >
      <div
        ref={body}
        className={styles["fc-nav-body"]}
        style={
          {
            "--fc-nav-height": height === 0 ? undefined : `${height}px`,
          } as CSSProperties
        }
      >
        <div className={`${styles["fc-nav-head"]} ${styles["fc-nav-step"]}`}>
          <a className="fc-logo-tile" href="/dashboard">
            <LogoMark className="text-primary size-7" />
          </a>
          <div
            className={`${styles["fc-nav-box"]} ${styles["fc-nav-store"]} flex min-w-0 grow items-center gap-2 px-3 text-start`}
            data-testid="store-switcher"
          >
            <span
              className="iconify lucide--store text-base-content/60 size-4.5 shrink-0"
              aria-hidden="true"
            />
            <span className="grow truncate text-sm font-medium">{store}</span>
            <span
              className="iconify lucide--chevrons-up-down text-base-content/50 size-4 shrink-0"
              aria-hidden="true"
            />
          </div>
          {onPhone && (
            <CommandBarWebsite
              className={`${styles["fc-nav-box"]} ${styles["fc-nav-website"]}`}
            />
          )}
        </div>

        {/* The tiles, on the ground of the box one types in. Every part of the menu is a grid of its own.
            A group's rows come right behind its tile and take a whole line: the tiles that follow fill the
            tile's own line first (`dense`), so the rows stand under that line at every width. */}
        <div className={`${styles["fc-nav-box"]} ${styles["fc-nav-panel"]}`}>
          <div
            ref={scroller}
            className="fc-sidebar-entries overscroll-contain"
            onWheel={onWheel}
            onTouchMove={onTouchMove}
            onKeyDown={onKeyDown}
          >
            <div ref={content} className={styles["fc-nav-content"]}>
              {parts.map((part, index) => (
                <Fragment key={part.label}>
                  {part.label !== "" && (
                    <hr
                      className={`${styles["fc-nav-rule"]} border-base-300`}
                    />
                  )}
                  <div className={styles["fc-nav-tiles"]}>
                    {part.entries.map((entry) =>
                      entry.item.children ? (
                        <Group
                          key={entry.item.label}
                          entry={entry}
                          openEntry={openEntry}
                          isOpened={openGroup === entry.item.label}
                          onPress={(event) => onGroupPress(event, entry.item)}
                        />
                      ) : (
                        <Tile
                          key={entry.item.label}
                          entry={entry}
                          active={entry.item === openEntry?.row}
                        />
                      ),
                    )}
                    {index === parts.length - 1 && (
                      <ProfileMenu
                        className={`${styles["fc-nav-step"]} ${styles["fc-nav-person"]}`}
                        look="phone"
                        style={at(part.next + 1)}
                        url={url}
                      />
                    )}
                  </div>
                </Fragment>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What a tile shows: the icon over the word, and the dot of a badge. */
function Face({ item }: { item: MenuItem }) {
  const { badge } = item;
  return (
    <>
      <span className="menu-tile-icon">
        <span className={`iconify ${item.icon ?? ""}`} aria-hidden="true" />
        {badge && (
          <span className={`menu-tile-dot ${badge.class}`} aria-hidden="true" />
        )}
      </span>
      <span className="menu-tile-label">{item.label}</span>
      {badge && <span className="sr-only">{badge.text}</span>}
    </>
  );
}

/** An entry without rows: the link to its page. */
function Tile({ entry, active }: { entry: NavEntry; active: boolean }) {
  const { item, place } = entry;
  return (
    <a
      className={`${styles["fc-nav-step"]} menu-tile ${active ? "active" : ""}`.trim()}
      style={at(place)}
      href={addressOf(item)}
      aria-current={active ? "page" : undefined}
    >
      <Face item={item} />
    </a>
  );
}

/** An entry with rows, and the rows, which take a line of their own below it. */
function Group({
  entry,
  openEntry,
  isOpened,
  onPress,
}: {
  entry: NavEntry;
  openEntry: OpenEntry | null;
  isOpened: boolean;
  onPress: (event: MouseEvent) => void;
}) {
  const { item, place } = entry;
  const isHere = item === openEntry?.item;
  const isMarked = isHere && (openEntry?.row === null || !isOpened);
  const className =
    `${styles["fc-nav-step"]} menu-tile ${isMarked ? "active" : ""}`.trim();
  const isPage = isHere && openEntry?.row === null;

  return (
    <>
      {item.route === undefined ? (
        <button
          type="button"
          className={className}
          style={at(place)}
          aria-current={isHere ? "true" : undefined}
          aria-expanded={isOpened}
          aria-controls={rowsId(entry)}
          onClick={onPress}
        >
          <Face item={item} />
        </button>
      ) : (
        <a
          className={className}
          style={at(place)}
          href={addressOf(item)}
          aria-current={isPage ? "page" : isHere ? "true" : undefined}
          aria-expanded={isOpened}
          aria-controls={rowsId(entry)}
          onClick={onPress}
        >
          <Face item={item} />
        </a>
      )}
      <div
        className={`${styles["fc-nav-rows"]} ${isOpened ? styles["fc-nav-rows-open"] : ""}`.trim()}
        role="group"
        id={rowsId(entry)}
        aria-label={item.label}
        data-group={item.label}
        inert={!isOpened}
      >
        <div className={styles["fc-nav-rows-in"]}>
          <div className={styles["fc-nav-rows-list"]}>
            {item.children?.map((page) => (
              <Row
                key={page.route}
                page={page}
                active={page === openEntry?.row}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** A page of a group. */
function Row({ page, active }: { page: MenuItem; active: boolean }) {
  const { badge } = page;
  return (
    <a
      className={`menu-item ${active ? "active" : ""}`.trim()}
      href={addressOf(page)}
      aria-current={active ? "page" : undefined}
    >
      <span className="min-w-0 grow truncate" title={page.label}>
        {page.label}
      </span>
      {badge && (
        <span className={`badge badge-xs ${badge.class} ms-auto text-[10px]`}>
          {badge.text}
        </span>
      )}
    </a>
  );
}
