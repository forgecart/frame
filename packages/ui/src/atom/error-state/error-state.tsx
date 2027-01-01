"use client";

import { useWords } from "../../words/words.ts";
import type { ErrorStateTone, ErrorStateVariant } from "./error-state.types.ts";
import { words } from "./words.ts";

/** Variant → its container. The banner is daisyUI's alert; the rest are not. */
const VARIANT_CLASSES: Record<ErrorStateVariant, string> = {
  banner: "alert items-start gap-3 text-sm",
  card: "card",
  inline: "flex items-start gap-2 py-2 text-sm",
  floating:
    "absolute left-1/2 top-4 z-30 w-80 -translate-x-1/2 rounded-box border border-base-300/60 bg-base-100 p-4 shadow-lg",
};

/** Tone → the banner's own colour. The other variants tint the ICON only. */
const TONE_ALERT: Record<ErrorStateTone, string> = {
  error: "alert-error",
  warning: "alert-warning",
};

/** Tone → ONE icon. Two tones, two glyphs, no third. */
const TONE_ICON: Record<ErrorStateTone, string> = {
  error: "lucide--alert-circle",
  warning: "lucide--triangle-alert",
};

/** Tone → the icon's ink outside a banner (inside one it is the alert's). */
const TONE_INK: Record<ErrorStateTone, string> = {
  error: "text-error",
  warning: "text-warning",
};

/** Variant → the retry button. Ghost xs inline, sm in a panel. */
const VARIANT_RETRY: Record<ErrorStateVariant, string> = {
  banner: "btn btn-ghost btn-xs gap-1",
  card: "btn btn-sm gap-1",
  inline: "btn btn-ghost btn-xs gap-1",
  floating: "btn btn-sm gap-1",
};

function containerOf(
  variant: ErrorStateVariant,
  tone: ErrorStateTone,
  inset: boolean,
): string {
  if (variant === "banner")
    return `${VARIANT_CLASSES.banner} ${TONE_ALERT[tone]}`;
  if (variant === "card" && inset) return "block";
  return VARIANT_CLASSES[variant];
}

/**
 * THE error state: one affordance for every failed read, in four layouts and
 * two tones.
 *
 * 1. `role="alert"` ALWAYS, on the outer element, never per caller: it is the
 *    attribute a page gets one chance to forget.
 * 2. ONE icon per tone.
 * 3. ONE retry, ONE label, "Try again", ghost-xs where it is inline and sm where
 *    it has a panel, and `busy` while it runs: a retry that cannot say it is
 *    retrying is pressed twice.
 * 4. A toast is never the whole state: the page says so too.
 *
 * `variant` is layout and `tone` is severity, deliberately two properties:
 * conflating them is how a soft warning ends up shouting in red. It never
 * retries itself, the caller owns the reload.
 *
 * @example
 * <ErrorState
 *   variant="card" title="Couldn't load this order"
 *   description="Check your connection, then try again." onRetry={reload}
 * />
 */
export function ErrorState({
  variant = "banner",
  tone = "error",
  title,
  description,
  retryLabel,
  busy = false,
  inset = false,
  onRetry,
}: {
  variant?: ErrorStateVariant;
  tone?: ErrorStateTone;
  title: string;
  description?: string;
  /**
   * The retry's words, `Try again` where none are given. `null` draws NO retry,
   * for a failure nothing on the page can undo (a refused save: the edit is kept
   * and the description says why). `""` is not `null` and keeps the button.
   */
  retryLabel?: string | null;
  busy?: boolean;
  /**
   * Draws the `card` variant's BODY without its panel. A surface that failed
   * inside a card of its own (a list, a widget) keeps that card: nesting the
   * panel would draw a second edge.
   */
  inset?: boolean;
  onRetry?: () => void;
}) {
  const { tryAgain, retrying } = useWords(words);
  const ink = variant === "banner" ? "" : TONE_INK[tone];
  const icon = (
    <span
      className={`iconify ${TONE_ICON[tone]} size-4 shrink-0 ${ink}`.trim()}
      aria-hidden="true"
    />
  );
  // ONE retry button for every layout, and none when `retryLabel` is null: a
  // failure nothing here can retry offers no inert "Try again".
  const retry = retryLabel !== null && (
    <button
      type="button"
      className={VARIANT_RETRY[variant]}
      data-testid={`error-retry-${variant}`}
      aria-busy={busy ? "true" : undefined}
      disabled={busy}
      onClick={() => onRetry?.()}
    >
      {busy ? (
        <>
          <span
            className="loading loading-spinner loading-xs"
            aria-hidden="true"
          />
          {retrying}
        </>
      ) : (
        <>
          <span
            className="iconify lucide--rotate-cw size-4"
            aria-hidden="true"
          />
          {retryLabel ?? tryAgain}
        </>
      )}
    </button>
  );
  return (
    <div
      role="alert"
      className={containerOf(variant, tone, inset)}
      data-testid={`error-${variant}`}
      data-tone={tone}
    >
      {variant === "card" ? (
        // The card variant owns the panel's whole body, so it centres itself.
        <div className="card-body items-center py-10 text-center">
          <div className="flex w-full min-w-0 flex-col items-center gap-2">
            {icon}
            <p className="text-base font-medium text-base-content/70">
              {title}
            </p>
            {description && (
              <p
                className="max-w-sm text-sm text-base-content/50"
                data-ground-ink="faint"
              >
                {description}
              </p>
            )}
            {retry}
          </div>
        </div>
      ) : (
        <>
          {icon}
          <div className="min-w-0 grow">
            <p className="font-medium">{title}</p>
            {description && (
              <p className="mt-0.5 text-sm opacity-80">{description}</p>
            )}
          </div>
          {retry}
        </>
      )}
    </div>
  );
}
