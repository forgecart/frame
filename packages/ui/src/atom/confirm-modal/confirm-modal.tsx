"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  type ReactNode,
} from "react";

import { waitsOutOfSight } from "../../util/stream/stream-turn-left.ts";
import { takeEscape } from "../../util/take-escape.ts";
import { useWords } from "../../words/words.ts";
import { BusyButton } from "../busy-button/busy-button.tsx";
import { words } from "./words.ts";

/** What the browser draws over every question: a dialog of its own, a menu. */
const TOP_LAYER = "dialog:modal, [popover]";

/** Not the question's are a key pressed in what lies over it, and any while it waits out of sight. */
function isMeant({ target }: KeyboardEvent, question: Element): boolean {
  if (waitsOutOfSight(question)) return false;
  const over = target instanceof Element ? target.closest(TOP_LAYER) : null;
  return over === null || over.contains(question);
}

/**
 * THE confirm: a daisyUI modal rendered open for as long as its caller draws it,
 * asking ONE question with a Cancel and a toned confirm (`Delete` on `btn-error`
 * where nothing else is given).
 *
 * A confirm that starts a request holds ONE busy phase: the caller keeps the
 * modal and sets `busy` until the request settles. While it runs the confirm
 * reads its present participle ("Deleting…"), and every other way out waits:
 * Cancel and the backdrop are disabled, Escape is ignored. So a delete in flight
 * can be neither pressed twice nor walked away from half-done. The caller then
 * closes the modal and reports the result.
 *
 * THE KEYBOARD goes to Cancel as the question comes, and back to where it was
 * once it is answered, unless something else has taken it by then.
 *
 * Its root is `position: fixed`. A caller that lives inside a transformed or
 * overflow-clipped box (daisyUI's `.modal-box` is one) draws it OUTSIDE that box,
 * as a direct child of its top-layer `<dialog>`. The outer element is
 * `display: contents`, so it takes no cell of a grid it stands in.
 *
 * @example
 * {pending && (
 *   <ConfirmModal
 *     title="Delete this location?"
 *     message={`${pending.name} is removed from your store. This cannot be undone.`}
 *     busy={deleting} onConfirmed={() => remove(pending)} onCancelled={() => setPending(null)}
 *   />
 * )}
 */
export function ConfirmModal({
  title,
  message,
  confirmLabel,
  confirmClass = "btn-error",
  confirmDisabled = false,
  busy = false,
  busyLabel,
  screen = false,
  onConfirmed,
  onCancelled,
  children,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  /** The confirm's tone. The alert glyph is drawn while this holds `btn-error`. */
  confirmClass?: string;
  /** The decision is not complete yet, a choice the caller still waits for. Cancel, the backdrop and Escape stay live. */
  confirmDisabled?: boolean;
  /** The confirmed request is in flight: the confirm is busy and nothing else answers. */
  busy?: boolean;
  busyLabel?: string;
  /** The question covers the whole window, the command bar with it. */
  screen?: boolean;
  onConfirmed: () => void;
  /** Cancel, a press beside the question, Escape. */
  onCancelled: () => void;
  /** The state of the decision, under the message: a choice to make, the refusal of the last attempt. */
  children?: ReactNode;
}) {
  const said = useWords(words);
  const titleId = `confirm-modal-title-${useId()}`;
  const question = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  /** What had the keyboard before the question came. */
  const before = useRef<Element>(null);

  /** Escape cancels, and nothing else. While the request is in flight it is swallowed. */
  const onEscape = useEffectEvent(() => {
    if (!busy) onCancelled();
  });
  useEffect(
    () =>
      takeEscape(
        document,
        (event) =>
          question.current !== null && isMeant(event, question.current),
        () => onEscape(),
      ),
    [],
  );

  useEffect(() => {
    before.current ??= document.activeElement;
    cancel.current?.focus();
    return () => {
      const back = before.current;
      if (!(back instanceof HTMLElement)) return;
      if (document.activeElement !== document.body) return;
      back.focus({ preventScroll: true });
    };
  }, []);

  /** The alert glyph belongs to a destructive confirm and to no other. */
  const destructive = confirmClass.split(/\s+/).includes("btn-error");
  return (
    <div className="contents" ref={question}>
      <div
        className="modal modal-open"
        data-testid="confirm-modal"
        data-overlay={screen ? "screen" : undefined}
      >
        <div
          className="modal-box"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="flex items-start gap-3">
            {destructive && (
              <span
                className="iconify lucide--alert-circle mt-0.5 size-5 shrink-0 text-error"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold" id={titleId}>
                {title}
              </h3>
              <p className="mt-1 text-sm text-base-content/60">{message}</p>
              {/* No box while nothing stands in it. */}
              <div className="mt-3 flex flex-col gap-3 empty:hidden">
                {children}
              </div>
            </div>
          </div>

          <div className="modal-action">
            <button
              ref={cancel}
              type="button"
              className="btn btn-ghost btn-sm"
              data-testid="confirm-modal-cancel"
              disabled={busy}
              onClick={() => onCancelled()}
            >
              {said.cancel}
            </button>
            <BusyButton
              type="button"
              className={`btn btn-sm gap-2 ${confirmClass}`}
              data-testid="confirm-modal-confirm"
              label={confirmLabel ?? said.delete}
              busyLabel={busyLabel ?? said.deleting}
              busy={busy}
              disabled={confirmDisabled}
              onClick={() => onConfirmed()}
            />
          </div>
        </div>
        <button
          type="button"
          className="modal-backdrop"
          aria-label={said.cancel}
          disabled={busy}
          // The second press of a double click does not cancel: it was meant for
          // the button that brought the question up.
          onClick={(event) => {
            if (event.detail < 2) onCancelled();
          }}
        />
      </div>
    </div>
  );
}
