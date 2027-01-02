"use client";

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type ToggleEvent,
} from "react";

import { useRights } from "@frame/data/person/person-provider.ts";
import { filterSettingsBands } from "@frame/data/service/permission.service.ts";
import { ScrollCard } from "@frame/ui/atom/scroll-card/scroll-card.tsx";
import { PageHeader } from "@frame/ui/molecule/page-header/page-header.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import { settingsBands } from "../../page/pages.ts";
import type { SettingsFrameBand } from "../../type/settings-frame.types.ts";
import {
  SETTINGS_PATH,
  blockScrollerOf,
  openSettingsRow,
  settingsFrameBands,
  settingsMenuFocusRow,
} from "../../util/settings-nav.util.ts";
import { useTurn } from "../../util/stream/stream-turn-context.ts";
import styles from "./settings.module.css";
import { words } from "./words.ts";

/** The rows a key moves between in the open menu. */
const ROW_SELECTOR = "a[href]";

/** A length for the style sheet. One that is not measured is missing, so that the sheet's own stands in for it. */
const pixels = (length: number | null) =>
  length === null ? undefined : `${length}px`;

/**
 * THE SETTINGS of the person who is signed in: the frame with the menu this person may
 * open, around the page of the settings that is open. Entries whose right the person does
 * not hold drop, and a group left without entries drops with them.
 */
export function Settings({ children }: { children?: ReactNode }) {
  const { rights } = useRights();
  const turn = useTurn();
  return (
    <SettingsFrame
      bands={settingsFrameBands(filterSettingsBands(settingsBands, rights))}
      url={turn?.url ?? SETTINGS_PATH}
    >
      {children}
    </SettingsFrame>
  );
}

/**
 * THE SETTINGS FRAME — the page around every page of the settings: ONE page
 * header (the page's only `h1`), the menu, and the page under a section header
 * of its own.
 *
 * ITS BANDS ARE THE PAGE'S (the frame is the named container `page`), never the
 * window's — beside an open chat a wide window's page is narrow:
 * - from a 48rem page the MENU stands beside the child, 16rem wide, held at the
 *   shell's rail line while the page scrolls. It is a card that ends the
 *   scroller's own inset over the scroller's foot — over the command bar where
 *   one floats — at rest as when it is pinned (`settings.module.css`), its
 *   rows scrolling inside it with the scroll card's count cue once the menu
 *   outgrows it — the one inner scroller a page keeps — and the open row kept
 *   in view there;
 * - below 48rem ONE CONTROL stands above the child — the open row's glyph and
 *   name, its band beside it — and opens the same menu as a popover as wide as
 *   the control, so a phone reads the page first instead of a screen of menu.
 *
 * THE OPEN ROW is read off `url`, the address of the page this frame is drawn
 * for. Several frames can stand in the column, and the browser has the address
 * of one of them alone.
 *
 * THE KEYBOARD: the control is a button (Enter or Space opens the menu); the
 * open menu takes the focus on the open row, which carries `autofocus`; ↑ ↓
 * wrap, Home and End jump; Escape — or a press outside — closes it and the
 * focus is back on the control. Choosing a row closes the menu.
 *
 * THE MENU is `settingsBandsOf` (service/sidebar.service.ts) through
 * `filterSettingsBands` of the permission service and `settingsFrameBands`
 * (util/settings-nav.util.ts): whoever draws the frame hands it in.
 */
export function SettingsFrame({
  bands,
  url,
  children,
}: {
  /** The menu the person may open. */
  bands: readonly SettingsFrameBand[];
  /** The address of the page this frame is drawn for. */
  url: string;
  /** The page. */
  children?: ReactNode;
}) {
  const said = useWords(words);
  const inTurn = useTurn() !== null;

  /** The open row — `null` on the bare frame. */
  const current = openSettingsRow(url, bands);
  /** The compact menu's row that carries `autofocus`: the focus lands on it as the menu shows. */
  const menuFocus = settingsMenuFocusRow(bands, current);

  /** The compact menu's popover id, and the anchor name it is placed against: an earlier Settings turn can still stand. */
  const id = useId();
  const menuId = `settings-menu-${id}`;
  const anchorName = `--settings-menu-${id}`;

  /**
   * The height of the box the page scrolls in, in px — the menu card's cap is
   * read off it, so the card ends inside the scroller whatever stands around
   * it (the command bar, the offline banner). `null` until measured.
   */
  const [scrollerHeight, setScrollerHeight] = useState<number | null>(null);

  /**
   * Where the menu RESTS, in px under the page's top — the page header's
   * block. Measured only inside a stream turn, where the menu's resting place
   * is the reader's for as long as the pinned one. The stylesheet takes it off
   * the room the card has pinned (`settings.module.css`): what is left is
   * all the card has under a page that stands at the column's top — the whole
   * cap in a browser whose scroll cannot move the cap, and the most the card's
   * least height asks for in one whose scroll does. Outside a turn the
   * header scrolls away once and the card is capped where it pins. `null`
   * there, and until measured.
   */
  const [menuRest, setMenuRest] = useState<number | null>(null);

  /**
   * How tall the menu's rows stand unscrolled, in px — the menu's whole
   * height, less the card's pad. Measured only inside a stream turn, where the
   * card's cap moves with the scroll: the stylesheet holds the nav to this run
   * — or to the room the card has pinned, where that is less — so the card
   * growing and shrinking inside it never moves the page's own height
   * (`settings.module.css`). Rounded UP: a hold a fraction of a pixel short
   * of the card would move with it. `null` outside a turn, and until
   * measured; 0 below a 48rem page, where the card is not drawn.
   */
  const [menuRun, setMenuRun] = useState<number | null>(null);

  /** A row was chosen in the open menu: the popover closes onto the new page, not onto the control. */
  const leaving = useRef(false);

  const hostRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const frame = frameRef.current;
    const columns = columnsRef.current;
    const run = runRef.current;
    if (!host || !frame || !columns || !run) return;
    const scroller = blockScrollerOf(host);
    if (scroller === null) return;
    // The frame's box answers the header above the menu growing or wrapping;
    // the run's, the menu gaining or losing a row and the card being drawn or not.
    const observer = new ResizeObserver(() => {
      setScrollerHeight(scroller.clientHeight);
      if (!inTurn) return;
      const rest =
        columns.getBoundingClientRect().top - frame.getBoundingClientRect().top;
      setMenuRest(Math.round(rest));
      setMenuRun(Math.ceil(run.getBoundingClientRect().height));
    });
    observer.observe(scroller);
    if (inTurn) {
      observer.observe(frame);
      observer.observe(run);
    }
    return () => observer.disconnect();
  }, [inTurn]);

  /**
   * A menu closed by Escape or a press outside gives the focus back to the
   * control. Its opening needs nothing here: the row marked `autofocus` took
   * the focus as the popover showed.
   */
  function onMenuToggle(event: ToggleEvent<HTMLDivElement>): void {
    if (event.newState === "open") return;
    if (leaving.current) {
      leaving.current = false;
      return;
    }
    const menu = event.currentTarget;
    const focused = menu.ownerDocument.activeElement;
    if (
      focused === null ||
      focused === menu.ownerDocument.body ||
      menu.contains(focused)
    )
      controlRef.current?.focus();
  }

  /** ↑ ↓ move between the open menu's rows and wrap; Home and End jump to its ends. */
  function onMenuKey(event: KeyboardEvent<HTMLDivElement>): void {
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(ROW_SELECTOR),
    );
    const at = rows.findIndex((row) => row === event.target);
    const last = rows.length - 1;
    const next = new Map<string, number>([
      ["ArrowDown", at >= last ? 0 : at + 1],
      ["ArrowUp", at <= 0 ? last : at - 1],
      ["Home", 0],
      ["End", last],
    ]).get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    rows.at(next)?.focus();
  }

  /** A row was pressed: in the open menu, close it — the link itself opens the page. */
  function onChoose(inMenu: boolean): void {
    if (!inMenu) return;
    leaving.current = true;
    menuRef.current?.hidePopover();
  }

  /**
   * THE MENU'S ROWS, drawn once for both readings: each band's eyebrow (its
   * caption as its title), its groups — a titled one under its sub-header —
   * and each row: glyph and name. The open row is `menu-active` and
   * `aria-current="page"`. In the list beside the child it is also the row the
   * scroll card keeps in view (`data-dl-scroll-keep`). In the menu the control
   * opens, the open row (else the first) carries `autofocus`: the popover's own
   * focusing steps move the focus to it as the menu shows — and scroll it into
   * view. Both readings stand in the document at once — the popover's rows must
   * be there before it shows, for those focusing steps — so each names its
   * bands and rows apart: `settings-menu-*` in the popover, `settings-nav-*` in
   * the list beside the child. One id, one element.
   */
  function rowsFor(inMenu: boolean): ReactNode {
    const idStem = inMenu ? "settings-menu-" : "settings-nav-";
    return bands.map((band, index) => (
      <Fragment key={band.scope}>
        <div
          className="flex flex-col"
          data-testid={`${idStem}band-${band.scope}`}
        >
          <p
            className="text-base-content/55 flex items-center gap-2 px-3 pt-2 pb-1 text-xs font-medium tracking-wide uppercase"
            title={band.caption}
          >
            <span
              className={`iconify ${band.icon} size-3.5 shrink-0`}
              aria-hidden="true"
            />
            {band.label}
          </p>
          {band.groups.map((group, place) => (
            <ul key={place} className="menu menu-sm w-full gap-0.5 p-0">
              {group.title && (
                <li className="menu-title pt-2">{group.title}</li>
              )}
              {group.rows.map((row) => {
                const isOpen = row.url === current?.url;
                return (
                  <li key={row.id}>
                    <a
                      // React's own `autoFocus` does not write the attribute, which the browser reads as the menu shows.
                      ref={(link) => {
                        link?.toggleAttribute(
                          "autofocus",
                          inMenu && row.url === menuFocus?.url,
                        );
                      }}
                      className={`flex items-center gap-2 ${isOpen ? "menu-active" : ""}`.trim()}
                      data-dl-scroll-item=""
                      href={row.url}
                      aria-current={isOpen ? "page" : undefined}
                      data-dl-scroll-keep={!inMenu && isOpen ? "" : undefined}
                      data-testid={`${idStem}row-${row.id}`}
                      onClick={() => onChoose(inMenu)}
                    >
                      <span
                        className={`iconify ${row.icon} size-4 shrink-0`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 grow truncate">{row.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
        {index < bands.length - 1 && (
          <hr className="border-base-content/10 mx-3 my-2" />
        )}
      </Fragment>
    ));
  }

  const lengths = {
    "--settings-scroller-h": pixels(scrollerHeight),
    "--settings-menu-rest": pixels(menuRest),
    "--settings-menu-run": pixels(menuRun),
  } as CSSProperties;

  return (
    <div ref={hostRef} className="block">
      {/* The named container `page`: the menu's two readings follow the FRAME's
          width, never the window's. It carries the lengths the menu card's cap is
          read off, all measured: `--settings-scroller-h`, the height of the box the
          page scrolls in — until it is measured the window's stands in — and, in a
          stream turn, `--settings-menu-rest`, how far under the page's top the menu
          rests, and `--settings-menu-run`, how tall the menu's rows stand
          unscrolled. */}
      <div
        ref={frameRef}
        className="@container/page flex min-w-0 flex-col"
        style={lengths}
      >
        <PageHeader title={said.settings} subtitle={said.about} />

        {/* From a 48rem page: the menu, 16rem and never narrower, beside the child.
            Below it ONE row each — the control, then the child right under it. */}
        <div
          ref={columnsRef}
          className={`${styles["fc-settings-columns"]} grid min-w-0 gap-4 @3xl/page:grid-cols-[16rem_minmax(0,1fr)] @3xl/page:items-start @3xl/page:gap-6`}
        >
          <nav
            className={`${styles["fc-settings-menu-nav"]} min-w-0 @3xl/page:sticky @3xl/page:top-(--fc-page-rail-top)`}
            aria-label={said.settings}
            data-testid="settings-nav"
          >
            {/* BELOW 48REM — ONE CONTROL: the open row's glyph and name, its band
                beside it, the chevron of a control that opens a list. The menu is a
                popover dropdown placed against the control and as wide as it;
                Escape and a press outside close it natively. */}
            <div className="@3xl/page:hidden">
              <button
                ref={controlRef}
                type="button"
                className="btn btn-block justify-start gap-2 font-normal"
                title={said.openMenu}
                popoverTarget={menuId}
                style={{ anchorName }}
                data-testid="settings-nav-switch"
              >
                <span
                  className={`iconify ${current?.icon ?? "lucide--settings"} size-4 shrink-0`}
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate font-medium">
                  {current?.label ?? said.settings}
                </span>
                {current !== null && (
                  <span className="text-base-content/55 min-w-0 truncate text-xs">
                    {current.band}
                  </span>
                )}
                <span
                  className="iconify lucide--chevrons-up-down text-base-content/55 ms-auto size-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
              <div
                ref={menuRef}
                popover="auto"
                className="dropdown rounded-box border-base-300 bg-base-100 text-base-content mt-1 max-h-[min(32rem,70dvh)] w-[anchor-size(width)] overflow-y-auto border p-2 shadow-lg"
                id={menuId}
                style={{ positionAnchor: anchorName }}
                onToggle={onMenuToggle}
                onKeyDown={onMenuKey}
                data-testid="settings-nav-menu"
              >
                {rowsFor(true)}
              </div>
            </div>

            {/* FROM 48REM — THE MENU BESIDE THE CHILD: a card held at the shell's
                rail line while the page scrolls, capped so that its foot stands the
                scroller's inset over the scroller's foot — over the command bar
                where one floats — at rest as when it is pinned
                (`fc-settings-menu-card`; the grid around it is the timeline that cap
                follows in the stream, and the nav — `fc-settings-menu-nav` — is held
                there to the most the card takes). Its rows scroll inside, the scroll
                card dissolving the end that hides some and keeping the open row —
                the one marked `data-dl-scroll-keep` — in view. The card's pad is
                `--fc-settings-menu-inset`, which that hold counts round the rows;
                the box in the scroll card is the rows' own, the one measured. */}
            <div
              className={`${styles["fc-settings-menu-card"]} card hidden @3xl/page:flex`}
              data-testid="settings-nav-list"
            >
              <div className="card-body min-h-0 p-(--fc-settings-menu-inset)">
                <ScrollCard
                  className="-me-(--fc-settings-menu-inset) min-h-0"
                  itemWord={said.section}
                  itemsWord={said.sections}
                >
                  <div ref={runRef}>{rowsFor(false)}</div>
                </ScrollCard>
              </div>
            </div>
          </nav>

          <div className="min-w-0" data-testid="settings-page">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
