"use client";

import type { ComponentProps } from "react";

import { useWords } from "../../words/words.ts";
import type { BusyButtonSize } from "./busy-button.types.ts";
import { words } from "./words.ts";

/** Size → the spinner that takes the icon's seat. */
const SPINNER_CLASSES: Record<BusyButtonSize, string> = {
  sm: "loading loading-spinner loading-xs",
  md: "loading loading-spinner loading-sm",
};

interface BusyButtonProps extends Omit<ComponentProps<"button">, "children"> {
  /** The request is in flight. */
  busy: boolean;
  /** The commit's words at rest. */
  label: string;
  /** The words while it runs, `Saving…` where none are given. */
  busyLabel?: string;
  /** An iconify class drawn before the label (`lucide--plus`); empty draws none. */
  icon?: string;
  /** `sm` for a `btn-sm` button, `md` for a full-size one: the size of the spinner. */
  size?: BusyButtonSize;
  /** The commit is not available yet: nothing to save, a form that is not valid. */
  disabled?: boolean;
}

/**
 * The busy button: every commit in the dashboard (Save, Create, Delete, Apply,
 * Publish, Send, Update). It is a native button that gets its classes, `type`,
 * test id and `onClick` from its caller; only its face is its own.
 *
 * 1. The spinner takes the icon's seat, so the label never jumps sideways when
 *    the request starts.
 * 2. The label changes to its present participle ("Save" → "Saving…").
 * 3. While the request runs it is `aria-busy` and disabled: a second press
 *    cannot land, and a screen reader hears why.
 *
 * While it is busy, the surface the commit belongs to holds still: its fields in
 * a disabled `fieldset`, every other way out disabled.
 *
 * The caller adds `gap-2`, so that the spinner or the icon stands off the label.
 *
 * @example
 * <BusyButton
 *   type="button" className="btn btn-primary btn-sm gap-2" data-testid="save-order"
 *   label="Save" busy={saving} disabled={!dirty} onClick={save}
 * />
 */
export function BusyButton({
  busy,
  label,
  busyLabel,
  icon = "",
  size = "sm",
  disabled = false,
  ...button
}: BusyButtonProps) {
  const { saving } = useWords(words);
  return (
    <button
      {...button}
      aria-busy={busy ? "true" : undefined}
      disabled={busy || disabled}
    >
      {busy ? (
        <>
          <span className={SPINNER_CLASSES[size]} aria-hidden="true" />
          {busyLabel ?? saving}
        </>
      ) : (
        <>
          {icon && (
            <span className={`iconify ${icon} size-4`} aria-hidden="true" />
          )}
          {label}
        </>
      )}
    </button>
  );
}
