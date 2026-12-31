/**
 * Layout of the {@link ErrorState}, independent of severity.
 *
 * - `banner`   — daisyUI's alert, above the content that failed.
 * - `card`     — the panel's whole body, centred, when the widget is gone.
 * - `inline`   — one row inside a card that still shows its label.
 * - `floating` — a panel over a canvas that cannot reflow.
 */
export type ErrorStateVariant = "banner" | "card" | "inline" | "floating";

/**
 * Severity of the {@link ErrorState}, independent of layout. Two tones and no
 * third: conflating them with the layout is how a soft warning ends up
 * rendered as `alert alert-error`.
 */
export type ErrorStateTone = "error" | "warning";
