"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from "react";

import { useWords } from "@frame/ui/words/words.ts";

import { useSidebarPlate } from "../../service/sidebar-plate.service.ts";
import {
  useErrand,
  useErrandStore,
} from "../../service/stream-chat.service.ts";
import { publishBarHeight } from "../../util/stream/stream-bar-height.ts";
import { useBarSeatRef } from "../stream-shell/bar-seat.ts";
import { CommandBarAnswer } from "./command-bar-answer.tsx";
import { CommandBarNav } from "./command-bar-nav.tsx";
import { CommandBarTool } from "./command-bar-tool.tsx";
import { CommandBarWebsite } from "./command-bar-website.tsx";
import { changeLog } from "./place/change-log.ts";
import { conversation } from "./place/conversation.ts";
import { publish } from "./place/publish.ts";
import { words } from "./words.ts";

/** The app surface — the box the bar floats over the foot of (styles/pages/layout.css). */
const APP_SURFACE = ".fc-app-surface";

/** An open modal that ends at the bar's top edge and is in sight (the overlay band, styles/core/overlay.css). */
const BAND_MODAL =
  '.modal.modal-open:not(:modal):not([data-overlay="screen"]):not([data-stream-turn-left] *)';

/** The menu over the bar, and the button that opens and closes it. */
const NAV_OR_OPENER =
  '#fc-command-bar-nav, [aria-controls="fc-command-bar-nav"]';

/** What stands in the bar's free places; `null` draws nothing. */
interface CommandBarPlaces {
  readonly conversation: ComponentType | null;
  readonly changeLog: ComponentType | null;
  readonly publish: ComponentType | null;
}

/** What the files in `place` say. */
const PLACES: CommandBarPlaces = { conversation, changeLog, publish };

/**
 * THE COMMAND BAR — the dashboard's header, at the bottom edge: a glass plate
 * floating over the foot of the app surface, the page scrolling on under it.
 *
 * It carries the conversation, in the middle, and what the open page has a use for. Before
 * them stands, below `lg`, where no menu stands beside the pages, the button that opens it.
 * What the parts in it are, the files in `place` say: one that says none draws nothing and
 * takes no room.
 *
 * ON A PHONE the bar has room for the conversation alone: the way to the site stands in the
 * menu (`onPhone` of `service/sidebar-plate.service.ts`).
 *
 * AN ORDER IS GIVEN HERE, and the bar says that it is being done and that it is done
 * (`service/errand.service.ts`). Only what the assistant has to say opens the conversation: in its
 * column, or, while that is out of view, on a card that rises from the bar until it is folded
 * away or the conversation comes into view. Whoever uses the bar or that card keeps it there.
 *
 * BELOW `lg` THE MENU RISES FROM THE BAR in the same way (`CommandBarNav`), over a veil on the
 * page. One of the two stands at a time: an open answer folds for the menu, and one that comes
 * meanwhile waits for it to go.
 *
 * THE OUTER ELEMENT IS THE BAR'S ROW, the `<footer>` its plate. The row spans the
 * surface and holds the plate off the surface's sides and floor, and off the menu
 * that stands beside it (styles/pages/layout.css); what the plate does not cover is
 * the page's, so a press or a wheel there goes to the column beneath — the row takes no
 * pointer, and the plate takes it back.
 *
 * `data-stream-bar` marks the plate for the stream: an arriving page never
 * takes the keyboard out of the bar. The height of the row, alone and with the
 * pieces over it, is published on the app surface for as long as it stands
 * (`publishBarHeight`): the room the surface keeps free at its foot, which the
 * content column takes back to run under the bar, and where whatever rides above
 * the bar ends.
 *
 * While a modal stands over the page the row is marked `data-under-modal` and
 * is the rest of that modal's scrim.
 */
export function CommandBar({
  className = "",
  places = PLACES,
}: {
  className?: string;
  /** Other parts than those of the files in `place`, for the sheet. No page gives it. */
  places?: CommandBarPlaces;
}) {
  const said = useWords(words);
  const { beside, onPhone, shown, show, toggle } = useSidebarPlate();
  const errand = useErrandStore();
  const isAnswerShown = useErrand((now) => now.isShown);
  const lines = useErrand((now) => now.lines);
  const seat = useBarSeatRef();
  const row = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  /** The menu was opened once: from then on it is there, and ready for the next time. */
  const [hasBeenShown, setHasBeenShown] = useState(shown);
  if (shown && !hasBeenShown) setHasBeenShown(true);
  const [navHeight, setNavHeight] = useState(0);
  /** The menu was opened with a key: the keyboard goes into it. */
  const [navByKey, setNavByKey] = useState(false);
  /** The card with a question and its answer stands. */
  const hasCard = isAnswerShown && !shown;
  const [cardHeight, setCardHeight] = useState(0);
  const answerHeight = isAnswerShown ? cardHeight : 0;
  /** How far the plate's glass reaches up: as high as the menu stands, or that card. */
  const rise = {
    "--fc-command-bar-risen-by": `${shown ? navHeight : answerHeight}px`,
  } as CSSProperties;

  useLayoutEffect(() => {
    const surface = row.current?.closest<HTMLElement>(APP_SURFACE);
    if (!row.current || !surface) return;
    return publishBarHeight(row.current, surface);
  }, []);

  // A modal comes and goes with the drawing of another part, which nobody tells the bar of:
  // it watches the document, and looks at most once for each frame.
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const modal = document.querySelector(BAND_MODAL);
      row.current?.toggleAttribute("data-under-modal", modal !== null);
    };
    look();
    const changes = new MutationObserver(() => {
      if (frame === 0) frame = requestAnimationFrame(look);
    });
    changes.observe(document, {
      childList: true,
      subtree: true,
      attributeFilter: ["class"],
    });
    return () => {
      changes.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  /** For the menu an open answer folds, and a phone's own keyboard goes: Safari leaves it to the text box. */
  function makeRoom(): void {
    errand.getState().fold();
    const writing = document.activeElement;
    if (writing instanceof HTMLTextAreaElement) writing.blur();
  }

  /** The ☰. A press that came from the keyboard has no pointer detail. */
  function toggleNav({ detail: presses }: MouseEvent): void {
    setNavByKey(presses === 0);
    if (!shown) makeRoom();
    toggle();
  }

  /** The menu goes and the page stays: a keyboard inside it goes back to the button that brought it. */
  function leaveNav(wasInside: boolean): void {
    show(false);
    if (wasInside) opener.current?.focus();
  }

  /** The bar itself is used: the menu over it has done its work. */
  function onBarPress({ target }: PointerEvent): void {
    if (!shown || !(target instanceof Element)) return;
    if (target.closest(NAV_OR_OPENER) === null) show(false);
  }

  const {
    conversation: Conversation,
    changeLog: ChangeLog,
    publish: Publish,
  } = places;
  return (
    <div
      ref={row}
      className={`fc-command-bar-row pointer-events-none ${className}`.trim()}
      data-nav-open={shown ? "" : undefined}
      onPointerDown={() => errand.getState().keep()}
      onKeyDown={() => errand.getState().keep()}
    >
      {/* THE PLATE. It is one line, and taller only while the text in its box is:
          the bar's row grows upward with it, the column behind keeps its box and
          pads its foot that much deeper.

          Three cells. The sides take what they need and the middle the rest. The first
          holds the menu's button where the menu does not stand beside the pages. The last
          holds the way to the shop's website. The side cells are as tall as the
          conversation's box at rest and sit on the plate's foot, so they stay beside its
          last line while a draft grows upward. What is not there on every
          page leaves its room to the box, and the bar's margins are the same without it.

          ON A PHONE THE BAR IS THE BOX'S, so that its words can be read. Before it stands the
          menu's button alone: the others are in that menu. What is left
          stands closer together, and the box ends where the menu's panel does.

          THE MIDDLE HOLDS THE CONVERSATION, and behind it the change log and Publish, below
          `lg` in a row over it. They take their room from the box alone, so the middle keeps
          its span and the plate its height. Where neither draws anything, their row is gone.

          THE GLASS IS A BOX OF ITS OWN, behind the cells — never the `<footer>`:
          a backdrop filter, a transform or containment on the footer would make it
          the containing block of the fixed layers its cells host, which are then laid out
          from the plate's corner and stretch the document below the viewport. The footer only
          isolates its stacking — which makes it the containing block of nothing —
          so the glass lies under the cells and over the page; it takes the
          footer's corners, and the page scrolling beneath shows through it.

          THE CARD with a question and its answer, and THE MENU, rise from the plate's edge. They
          are out of the layout, so the row keeps the height it publishes. They have no glass: the
          plate's own reaches up behind them, so each is one shape with it at every moment of its
          way. */}
      {!beside && (
        <div
          className="fc-command-bar-veil"
          aria-hidden="true"
          data-testid="phone-menu-veil"
          onClick={() => show(false)}
        />
      )}
      <footer
        className={`fc-command-bar pointer-events-auto relative isolate grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2 px-3 py-2 max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-0.5 max-sm:ps-1.5 max-sm:pe-2 sm:gap-3 sm:px-4 lg:gap-0 lg:px-0 ${shown || isAnswerShown ? "fc-command-bar-risen" : ""}`}
        style={rise}
        data-stream-bar=""
        data-testid="command-bar"
        onPointerDown={onBarPress}
      >
        <div
          className="fc-glass absolute inset-0 -z-10 rounded-[inherit]"
          aria-hidden="true"
        />

        <CommandBarAnswer
          lines={hasCard ? lines : null}
          onMeasured={setCardHeight}
          onScrolled={() => errand.getState().keep()}
          onFolded={() => errand.getState().fold()}
        />

        {hasBeenShown && !beside && (
          <CommandBarNav
            isOpen={shown}
            takesFocus={navByKey}
            onMeasured={setNavHeight}
            onChosen={() => show(false)}
            onLeft={leaveNav}
          />
        )}

        <div className="flex h-12.5 items-center lg:ps-2">
          {/* A button, not a `<label for>`: a label is nothing a keyboard can press. */}
          {!beside && (
            <button
              ref={opener}
              type="button"
              className="fc-nav-opener btn btn-ghost btn-sm btn-square shrink-0 lg:ms-2 lg:me-3"
              aria-label={said.navigation}
              aria-controls="fc-command-bar-nav"
              aria-expanded={shown}
              data-testid="command-bar-menu"
              onClick={toggleNav}
            >
              <span
                className="iconify lucide--menu size-4"
                aria-hidden="true"
              />
              <span className="iconify lucide--x size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          ref={seat}
          className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)_max-content] items-end lg:ps-2"
        >
          {Conversation && (
            <div className="block min-w-0 max-lg:col-span-full max-lg:row-start-2 lg:col-start-2 lg:row-start-1">
              <Conversation />
            </div>
          )}
          {(ChangeLog || Publish) && (
            <div className="col-start-3 row-start-1 flex min-w-0 items-center justify-end gap-1 max-lg:pb-1.5 lg:h-12.5 empty:hidden">
              {ChangeLog && <ChangeLog />}
              {Publish && <Publish />}
            </div>
          )}
        </div>

        {/* The server knows no width and draws it always: the class keeps it out of sight on a phone until then. */}
        {!onPhone && (
          <div className="flex h-12.5 items-center justify-self-end max-sm:hidden lg:pr-4 lg:pl-3">
            <CommandBarTool side="end" stands>
              <CommandBarWebsite className="btn btn-ghost btn-sm btn-square me-2" />
            </CommandBarTool>
          </div>
        )}
      </footer>
    </div>
  );
}
