"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
} from "react";

import { ConfirmModal } from "@frame/ui/atom/confirm-modal/confirm-modal.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import styles from "./command-bar-chat-menu.module.css";
import { words } from "./command-bar-chat-menu.words.ts";

interface CommandBarChatMenuProps {
  /** The conversation can be left for another: no reply streams, and no message waits or is unsent. */
  canSwitch: boolean;
  /** Why a new chat waits, when it is a message that holds it. */
  switchHint: string | null;
  /** A conversation is open — there is one to delete. */
  ready: boolean;
  /** A new chat is wanted. */
  onNew: () => void;
  /** The conversation is to be deleted: it was asked for, and answered with a yes. */
  onDelete: () => void;
  /** The menu was folded: the focus is the seat's to place. */
  onFolded: () => void;
}

/**
 * THE PLUS BEFORE THE WORDS IN THE COMMAND BAR'S COMPOSER — the conversation's own controls: a new
 * chat, and last delete (asked first, in a top-layer dialog). The composer's line has room for the
 * words that way.
 *
 * A FOCUS MENU IS FOLDED BY MOVING THE FOCUS. It is open for as long as something in it holds the
 * focus, so a pick and Escape both hand the focus on (`onFolded`) — the seat puts the caret in its
 * box, where the next key belongs. A row that opens a dialog hands it on first: the dialog then gives
 * it back to the box when it closes.
 *
 * It carries its dialog with it: the delete's confirm host opens into the browser's top layer, so
 * where it is mounted draws nothing.
 */
export function CommandBarChatMenu({
  canSwitch,
  switchHint,
  ready,
  onNew,
  onDelete,
  onFolded,
}: CommandBarChatMenuProps) {
  const said = useWords(words);
  const hostRef = useRef<HTMLDivElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  /** The delete's confirm is up in its top-layer host. */
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // The confirm is drawn by now, and has not asked for the keyboard yet: a closed dialog takes none.
  useLayoutEffect(() => {
    if (confirmingDelete) deleteDialogRef.current?.showModal();
  }, [confirmingDelete]);

  /** Leave the open thread where it is and start an untitled one. */
  function newChat(): void {
    foldMenu();
    onNew();
  }

  /** Ask first, in the top-layer host. */
  function askDelete(): void {
    foldMenu();
    setConfirmingDelete(true);
  }

  function onDeleteConfirmed(): void {
    closeDeleteHost();
    onDelete();
  }

  function closeDeleteHost(): void {
    setConfirmingDelete(false);
    deleteDialogRef.current?.close();
  }

  /** Escape folds the menu, and means nothing else then. */
  function onEscape(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)
      return;
    event.preventDefault();
    event.stopPropagation();
    foldMenu();
  }

  /**
   * Fold the menu: the focus is handed on. Should nothing have taken it — the seat's box cannot while
   * it is disabled — it is let go, which folds the menu all the same.
   */
  function foldMenu(): void {
    onFolded();
    const active = document.activeElement;
    if (active instanceof HTMLElement && hostRef.current?.contains(active))
      active.blur();
  }

  return (
    <div ref={hostRef} className="flex shrink-0">
      {/* THE PLUS — the conversation's own controls, opening upward. The menu is the plate's, not the
          button's: it stands over the plate as the pieces do, from where the card begins, so a long
          draft in the box never lies under it. Below `sm` it spans the plate. */}
      <div
        className="dropdown dropdown-top static shrink-0"
        onKeyDown={onEscape}
      >
        <div
          tabIndex={0}
          role="button"
          className="btn btn-ghost btn-sm btn-circle"
          aria-label={said.attachAndMore}
          title={said.attachAndMore}
          data-testid="command-bar-more"
        >
          <span
            className={`${styles["fc-plus-sign"]} iconify lucide--plus size-4.5`}
            aria-hidden="true"
          />
        </div>
        <ul
          tabIndex={0}
          className={`${styles["fc-plus-menu"]} dropdown-content menu bg-base-100 border-base-300 rounded-box text-base-content z-10 w-60 border p-2 text-sm shadow-lg max-sm:inset-x-0 max-sm:w-auto`}
          data-testid="command-bar-more-menu"
        >
          <li
            className={canSwitch ? undefined : "menu-disabled"}
            title={switchHint ?? undefined}
          >
            <button
              type="button"
              disabled={!canSwitch}
              onClick={newChat}
              data-testid="command-bar-more-new"
            >
              <span
                className="iconify lucide--square-pen size-4"
                aria-hidden="true"
              />
              {said.newChat}
            </button>
          </li>
          {/* Stays enabled while a reply streams — cutting the turn is the point. */}
          <li className={ready ? undefined : "menu-disabled"}>
            <button
              type="button"
              className={ready ? "text-error" : undefined}
              disabled={!ready}
              onClick={askDelete}
              data-testid="command-bar-more-delete"
            >
              <span
                className="iconify lucide--trash-2 size-4"
                aria-hidden="true"
              />
              {said.deleteConversation}
            </button>
          </li>
        </ul>
      </div>

      {/* The delete's confirm host: an empty full-bleed dialog opened into the top layer; the shared
          confirm mounts as its direct child and paints the dim itself, so the host stays transparent. */}
      <dialog
        ref={deleteDialogRef}
        className="modal h-screen max-h-none w-screen max-w-none bg-transparent"
        aria-label={said.deleteConversation}
        onCancel={keepOpen}
        data-testid="command-bar-delete-dialog"
      >
        {confirmingDelete && (
          <ConfirmModal
            title={said.deleteThisConversation}
            message={said.deleteMessage}
            onConfirmed={onDeleteConfirmed}
            onCancelled={closeDeleteHost}
          />
        )}
      </dialog>
    </div>
  );
}

/** A close request on the host itself: the confirm owns its dismissal. */
function keepOpen(event: SyntheticEvent): void {
  event.preventDefault();
}
