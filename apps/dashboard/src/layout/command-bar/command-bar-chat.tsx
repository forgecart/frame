"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { flushSync } from "react-dom";

import { useWords } from "@frame/ui/words/words.ts";

import { ChatActivityStrip } from "../../atom/chat-activity-strip/chat-activity-strip.tsx";
import { ChatArchivedLine } from "../../atom/chat-archived-line/chat-archived-line.tsx";
import { ChatOfflineLine } from "../../atom/chat-offline-line/chat-offline-line.tsx";
import {
  ChatMessageInput,
  type ChatMessageInputHandle,
} from "../../molecule/chat-message-input/chat-message-input.tsx";
import { ChatQueueTray } from "../../molecule/chat-queue-tray/chat-queue-tray.tsx";
import { turnInView } from "../../service/open-page.service.ts";
import { useSidebarPlate } from "../../service/sidebar-plate.service.ts";
import {
  useChatNow,
  useChatSession,
  useChatSessionStore,
  useErrand,
  useErrandStore,
} from "../../service/stream-chat.service.ts";
import { useStreamStore } from "../../service/stream.service.ts";
import { chatOfflineLine } from "../../util/chat-offline-words.util.ts";
import { originOf } from "../../util/chat-origin.util.ts";
import { waitWords } from "../../util/chat-queue-words.util.ts";
import { CommandBarChatMenu } from "./command-bar-chat-menu.tsx";
import { words as menuWords } from "./command-bar-chat-menu.words.ts";
import { words } from "./command-bar-chat.words.ts";
import { CommandBarErrand } from "./command-bar-errand.tsx";

/**
 * THE CONVERSATION'S SEAT IN THE COMMAND BAR — the one place to type to the assistant.
 *
 * A REPLY NEVER CLOSES THE BOX. A message sent while the assistant answers is taken: it stands in
 * the queue's tray over the bar and goes when the reply before it finished, in the order it was sent
 * — the send button says so (`queueing`), and Stop stands beside it. The box closes only where nothing
 * can be said at all: offline, and in an archived conversation.
 *
 * THE SESSION IS ASKED FOR ON THE FIRST FOCUS, never at mount: the bar is on every page, and a page
 * that is only looked at opens no conversation. Until it is open the box takes typing and holds the
 * draft; the send waits (`ready`).
 *
 * THE BAR IS ONE LINE. What stands over the box stands above the bar, a piece of its own
 * (styles/pages/layout.css); only the text typed into the box makes it taller.
 *
 * AN ERRAND begins with a message. Its tab stands over the bar's edge. When it is done the empty box
 * says so, until something is written in it. The answer is had from the box's row, and Escape folds
 * it away where it stands open over the bar.
 */
export function CommandBarChat() {
  const said = useWords(words);
  const menuSaid = useWords(menuWords);
  const { onPhone } = useSidebarPlate();
  const stream = useStreamStore();

  const errand = useErrandStore();
  const tab = useErrand((now) => now.tab);
  const isShown = useErrand((now) => now.isShown);
  const confirmation = useErrand((now) => now.confirmation);
  const offered = useErrand((now) => now.offered);
  const status = useErrand((now) => now.status);

  const session = useChatSessionStore();
  const streaming = useChatSession((now) => now.streaming);
  const offline = useChatSession((now) => now.offline);
  const returned = useChatSession((now) => now.returned);
  const closed = useChatSession((now) => now.offline || now.readOnly);
  const sendable = useChatSession((now) => now.ready);
  const queueing = useChatSession(
    (now) => now.streaming || now.thread.waiting.length > 0,
  );
  const canSwitch = useChatSession((now) => now.canSwitch);
  const thread = useChatSession((now) => now.thread);
  const connection = useChatSession((now) => now.connection);
  const fault = useChatSession((now) => now.fault);
  const monthRefused = useChatSession((now) => now.monthRefused);
  const readOnly = useChatSession((now) => now.readOnly);
  const unsent = useChatSession((now) => now.unsent);
  const takingBack = useChatSession((now) => now.takingBack);
  const now = useChatNow();

  const offlineLine = chatOfflineLine({
    connection,
    faultCode: fault?.code ?? null,
    thread,
    monthRefused,
    now: new Date(now),
  });
  const { waiting } = thread;
  const reason =
    waiting.length > 0 ? waitWords(thread.wait, thread.earlier) : null;
  // The tab tells of a message that was just sent, until nobody can be reached. One that the
  // engine has already waits there, also where its answer is still on its way.
  const notSent = useMemo(
    () =>
      unsent.filter(
        ({ id }) =>
          (offline || !session.getState().wasSaid(id)) &&
          !waiting.some((each) => each.id === id),
      ),
    [session, unsent, offline, waiting],
  );

  /** Why a new chat waits, when it is a message that holds it. */
  let switchHint: string | null = null;
  if (waiting.length > 0) switchHint = menuSaid.queuedFirst;
  else if (unsent.length > 0) switchHint = menuSaid.stillSending;

  const seatRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<ChatMessageInputHandle>(null);
  /** What holds the tab, also while the tab goes. */
  const lineRef = useRef<HTMLDivElement>(null);
  /** The session was asked for — by the first focus in the seat. */
  const asked = useRef(false);

  /** The first focus anywhere in the seat asks for the session; a later one never re-asks. */
  const ask = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    session.getState().connect();
  }, [session]);

  // A person can be in the box before the page is ready, and nobody has heard of that focus.
  useEffect(() => {
    if (seatRef.current?.contains(document.activeElement)) ask();
  }, [ask]);

  useEffect(
    () =>
      errand.getState().mindBox(() => {
        const box = boxRef.current;
        return box === null || !box.isBlank() || !box.holdsLine();
      }),
    [errand],
  );

  // Command or Control with Enter is the way to the box from anywhere, also from inside it.
  useEffect(() => {
    function hear(event: globalThis.KeyboardEvent): void {
      if (event.key !== "Enter" || event.shiftKey || event.altKey) return;
      if (!event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      boxRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", hear);
    return () => document.removeEventListener("keydown", hear);
  }, []);

  // The tab goes by itself. A keyboard that stood on it comes to the box, before the tab is out of reach.
  useLayoutEffect(() => {
    if (tab === null && lineRef.current?.contains(document.activeElement))
      boxRef.current?.focus({ preventScroll: true });
  }, [tab]);

  // The words of a refused message come back, in front of what was typed meanwhile.
  useEffect(() => {
    const box = boxRef.current;
    const refused = session.getState().returned;
    if (returned === null || refused === null || box === null) return;
    const typed = box.typed();
    box.hold(typed === "" ? refused : `${refused}\n\n${typed}`);
    session.getState().takeReturned();
  }, [session, returned]);

  function onSend(text: string): void {
    const inView = turnInView(stream.getState());
    errand.getState().onSent();
    session.getState().send(text, originOf(inView?.url ?? null));
  }

  /** They write: what was done is said no more. */
  function onTyped(text: string): void {
    if (text !== "") errand.getState().letGo();
  }

  /** The conversation stays where it is, and a new one begins in the box. It is also the archived one's way out. */
  function newChat(): void {
    // The box is drawn open before it gets the caret: a closed one takes none.
    flushSync(() => session.getState().startNew());
    boxRef.current?.focus({ preventScroll: true });
  }

  /** The answer is wanted, and its button goes. The keyboard that stood on it comes to the box. */
  function onShow({ detail: presses }: MouseEvent): void {
    errand.getState().show();
    if (presses === 0) boxRef.current?.focus({ preventScroll: true });
  }

  /**
   * The answer that stands open over the bar folds away, unless the key has a nearer use: in the box,
   * or in a dialog over it. Used in here it goes no further: a window over the page hears it only
   * when it was not.
   */
  function onEscape(event: KeyboardEvent): void {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    const { target } = event;
    const inDialog =
      target instanceof Element && target.closest("dialog") !== null;
    if (!inDialog && !event.defaultPrevented) {
      if (!errand.getState().isShown) return;
      errand.getState().fold();
      event.preventDefault();
    }
    event.stopPropagation();
  }

  return (
    <div ref={seatRef} className="contents" onFocus={ask} onKeyDown={onEscape}>
      {/* The box stays open while a reply streams: a message sent meanwhile waits and goes in its turn. */}
      <ChatMessageInput
        ref={boxRef}
        confirmation={confirmation}
        placeholder={onPhone ? said.ask : undefined}
        disabled={closed}
        sendable={sendable}
        stoppable={streaming && !offline}
        queueing={queueing}
        onSend={onSend}
        onStop={() => session.getState().stop()}
        onTyped={onTyped}
        start={
          <CommandBarChatMenu
            canSwitch={canSwitch}
            switchHint={switchHint}
            // A conversation is made with its first message: before that there is none to delete.
            ready={sendable && thread.id !== null}
            onNew={newChat}
            onDelete={() => session.getState().deleteOpen()}
            onFolded={() => boxRef.current?.focus({ preventScroll: true })}
          />
        }
        // What stands on the bar's edge, when something does, each a cell of one plate. From the
        // top: why nothing goes on (with its retry) or an archived conversation (with the way out),
        // why the first message waits, the queued messages, and nearest to the box one line with
        // what the assistant is at.
        top={
          <>
            <ChatOfflineLine
              line={offlineLine}
              onRetry={() => session.getState().connect()}
            />
            <ChatArchivedLine
              isShown={readOnly && offlineLine === null}
              onLeft={newChat}
            />
            <ChatActivityStrip
              view={reason === null ? null : { kind: "waiting", text: reason }}
            />
            <ChatQueueTray
              threadId={thread.id}
              waiting={waiting}
              unsent={notSent}
              hasReason={reason !== null}
              takingBack={takingBack}
              wasTakenBack={session.getState().wasTakenBack}
              onTakeBack={(runId) => session.getState().takeBack(runId)}
              onTakeAway={(id) => session.getState().takeAway(id)}
            />
            <div ref={lineRef} className="fc-chat-line">
              <CommandBarErrand
                tab={tab}
                isShown={isShown}
                onPress={() => errand.getState().toggle()}
              />
            </div>
          </>
        }
      >
        {offered && (
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-circle shrink-0"
            aria-label={said.showTheAnswer}
            title={said.showTheAnswer}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onShow}
            data-testid="command-bar-answer-show"
          >
            <span
              className="iconify lucide--message-square-text size-4"
              aria-hidden="true"
            />
          </button>
        )}
      </ChatMessageInput>
      <p
        className="sr-only"
        role="status"
        data-testid="command-bar-errand-status"
      >
        {status}
      </p>
    </div>
  );
}
